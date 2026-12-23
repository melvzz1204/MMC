import { verify as argonVerify } from 'argon2'
import bcrypt from 'bcryptjs'
import { normalizeEmail, ROLE_LABELS, type Role } from '@mmc/shared'
import type { AuthUser } from '../../types/auth'
import { Invitation, PasswordResetToken, Session, User } from '../../db/models'
import { withTransaction } from '../../db/transaction'
import { AppError } from '../../utils/AppError'
import { generateToken, hashToken } from '../../utils/crypto'
import { serializeUser } from '../../utils/access'
import { recordAudit } from '../../services/audit.service'
import { enqueueJob, JOB_TYPES } from '../../services/job.service'
import { notifyTeamMemberJoined } from '../../services/notification.service'
import { realtimeHub } from '../../realtime/hub'

const BCRYPT_ROUNDS = 12

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS)
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    if (/^\$2[aby]\$\d{2}\$/.test(hash)) {
      return await bcrypt.compare(password, hash)
    }
    if (hash.startsWith('$argon2')) {
      return await argonVerify(hash, password)
    }
    return false
  } catch {
    return false
  }
}

export interface SessionPolicy {
  idleMs: number
  absoluteMs: number
}

export async function createSessionForUser(
  user: any,
  policy: SessionPolicy,
  requestMeta: { ip?: string; userAgent?: string } = {},
) {
  const token = generateToken(32)
  const csrfToken = generateToken(24)
  const now = Date.now()
  const absoluteExpiresAt = new Date(now + policy.absoluteMs)
  const expiresAt = new Date(Math.min(now + policy.idleMs, absoluteExpiresAt.getTime()))

  await Session.create({
    userId: user._id,
    tokenHash: hashToken(token),
    csrfToken,
    expiresAt,
    absoluteExpiresAt,
    lastSeenAt: new Date(now),
    ip: requestMeta.ip ?? '',
    userAgent: (requestMeta.userAgent ?? '').slice(0, 300),
  })

  return {
    token,
    csrfToken,
    user: serializeUser(user),
  }
}

export async function loginWithPassword(
  emailInput: string,
  password: string,
  policy: SessionPolicy,
  requestMeta: { ip?: string; userAgent?: string } = {},
) {
  const emailNormalized = normalizeEmail(emailInput)
  const user = await User.findOne({ emailNormalized }).select('+passwordHash')
  const invalid = () =>
    new AppError('Email or password is incorrect.', {
      status: 401,
      code: 'INVALID_CREDENTIALS',
    })

  if (!user || user.status !== 'active' || !user.passwordHash) {
    throw invalid()
  }

  const ok = await verifyPassword(user.passwordHash, password)
  if (!ok) throw invalid()

  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } })
  const session = await createSessionForUser(user, policy, requestMeta)
  await recordAudit(
    {
      actor: session.user,
      action: 'auth.login',
      entityType: 'user',
      entityId: session.user.id,
      summary: 'Signed in to the dashboard.',
      ip: requestMeta.ip,
    },
  ).catch(() => undefined)

  return session
}

export async function logoutSession(sessionId: string) {
  await Session.deleteOne({ _id: sessionId })
  realtimeHub.disconnectSession(sessionId, 4401, 'Signed out')
}

export async function inviteUser(input: {
  email: string
  fullName: string
  role: Role
  actor: AuthUser
  appBaseUrl: string
  isProduction: boolean
  ip?: string
}) {
  const emailNormalized = normalizeEmail(input.email)
  const existingUser = await User.findOne({ emailNormalized }).lean()
  if (existingUser) {
    throw new AppError('A team account with this email already exists.', {
      status: 409,
      code: 'CONFLICT',
      fields: { email: 'A team account with this email already exists.' },
    })
  }

  await Invitation.deleteMany({ emailNormalized, acceptedAt: null })

  const rawToken = generateToken(32)
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000)
  const invitation = await Invitation.create({
    email: input.email.trim(),
    emailNormalized,
    fullName: input.fullName.trim(),
    role: input.role,
    tokenHash: hashToken(rawToken),
    expiresAt,
    invitedBy: input.actor.id,
  })

  const inviteUrl = `${input.appBaseUrl}/accept-invite?token=${rawToken}`

  try {
    await enqueueJob({
      type: JOB_TYPES.INVITE_EMAIL,
      payload: {
        to: invitation.email,
        fullName: invitation.fullName,
        roleLabel: ROLE_LABELS[input.role],
        invitedByName: input.actor.fullName,
        inviteUrl,
      },
      idempotencyKey: `invite:${invitation._id}`,
    })
  } catch {
    // The invitation record remains valid; the email job can be re-queued by an admin.
  }

  await recordAudit(
    {
      actor: input.actor,
      action: 'users.invite',
      entityType: 'user',
      entityId: String(invitation._id),
      summary: `Invited ${invitation.email} as ${ROLE_LABELS[input.role]}.`,
      ip: input.ip,
    },
  ).catch(() => undefined)

  return {
    id: String(invitation._id),
    email: invitation.email,
    fullName: invitation.fullName,
    role: invitation.role,
    expiresAt: invitation.expiresAt,
    inviteUrl: input.isProduction ? undefined : inviteUrl,
  }
}

export async function getPendingInvitation(token: string) {
  const invitation = await Invitation.findOne({
    tokenHash: hashToken(token),
    acceptedAt: null,
    expiresAt: { $gt: new Date() },
  }).lean()

  if (!invitation) {
    throw new AppError('This invitation is invalid or has expired.', {
      status: 400,
      code: 'INVITE_INVALID',
    })
  }

  return {
    email: invitation.email,
    fullName: invitation.fullName,
    role: invitation.role,
  }
}

export async function acceptInvitation(input: {
  token: string
  fullName: string
  password: string
  requestMeta?: { ip?: string; userAgent?: string }
}) {
  const passwordHash = await hashPassword(input.password)

  const created = await withTransaction(async (session) => {
    const invitation = await Invitation.findOne({
      tokenHash: hashToken(input.token),
      acceptedAt: null,
      expiresAt: { $gt: new Date() },
    }).session(session)

    if (!invitation) {
      throw new AppError('This invitation is invalid or has expired.', {
        status: 400,
        code: 'INVITE_INVALID',
      })
    }

    const existing = await User.findOne({ emailNormalized: invitation.emailNormalized }).session(session)
    if (existing) {
      throw new AppError('A team account with this email already exists.', {
        status: 409,
        code: 'CONFLICT',
      })
    }

    const [user] = await User.create(
      [
        {
          emailNormalized: invitation.emailNormalized,
          email: invitation.email,
          fullName: input.fullName.trim(),
          role: invitation.role,
          status: 'active',
          passwordHash,
          canViewFinancials: false,
          invitedBy: invitation.invitedBy,
        },
      ],
      { session },
    )

    invitation.acceptedAt = new Date()
    await invitation.save({ session })
    return user
  })

  const user = serializeUser(created)
  await recordAudit({
    actor: user,
    action: 'users.accept_invite',
    entityType: 'user',
    entityId: String(created._id),
    summary: 'Accepted invitation and activated account.',
    ip: input.requestMeta?.ip,
  }).catch(() => undefined)
  await notifyTeamMemberJoined(user).catch(() => undefined)

  return user
}

export async function requestPasswordReset(emailInput: string, appBaseUrl: string) {
  const emailNormalized = normalizeEmail(emailInput)
  const user = await User.findOne({ emailNormalized, status: 'active' }).lean()
  if (!user) return

  await PasswordResetToken.deleteMany({ userId: user._id, usedAt: null })
  const rawToken = generateToken(32)
  const token = await PasswordResetToken.create({
    userId: user._id,
    tokenHash: hashToken(rawToken),
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
  })

  await enqueueJob({
    type: JOB_TYPES.PASSWORD_RESET_EMAIL,
    payload: {
      to: user.email,
      fullName: user.fullName,
      resetUrl: `${appBaseUrl}/reset-password?token=${rawToken}`,
    },
    idempotencyKey: `password-reset:${token._id}`,
  }).catch(() => undefined)
}

export async function resetPasswordWithToken(tokenInput: string, newPassword: string) {
  const passwordHash = await hashPassword(newPassword)
  const now = new Date()

  const userId = await withTransaction(async (session) => {
    const token = await PasswordResetToken.findOneAndUpdate(
      {
        tokenHash: hashToken(tokenInput),
        usedAt: null,
        expiresAt: { $gt: now },
      },
      { $set: { usedAt: now } },
      { returnDocument: 'after', session },
    )

    if (!token) {
      throw new AppError('This password reset link is invalid or has expired.', {
        status: 400,
        code: 'RESET_TOKEN_INVALID',
      })
    }

    const user = await User.findById(token.userId).session(session)
    if (!user || user.status !== 'active') {
      throw new AppError('This account is no longer active.', {
        status: 400,
        code: 'RESET_TOKEN_INVALID',
      })
    }

    user.passwordHash = passwordHash
    await user.save({ session })
    await Session.deleteMany({ userId: user._id }).session(session)
    await PasswordResetToken.updateMany(
      { userId: user._id, usedAt: null },
      { $set: { usedAt: now } },
      { session },
    )
    return String(user._id)
  })

  await recordAudit({
    action: 'auth.password_reset',
    entityType: 'user',
    entityId: userId,
    summary: 'Password reset completed; existing sessions were revoked.',
  }).catch(() => undefined)
  realtimeHub.disconnectUser(userId, 4401, 'Password reset')
}
