import { Types } from 'mongoose'
import { PUSH_CHANNEL_DEFAULT, PUSH_CHANNEL_IMPORTANT } from '@mmc/shared'
import { PushToken } from '../db/models'
import { AppError } from '../utils/AppError'

const ObjectId = Types.ObjectId

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send'
const PUSH_CHUNK_SIZE = 100
const PUSH_TOKEN_PATTERN = /^Expo(nent)?PushToken\[.+\]$/

export function isExpoPushToken(token: string): boolean {
  return PUSH_TOKEN_PATTERN.test(token)
}

export async function registerPushToken(
  userId: string,
  input: {
    token: string
    platform: 'android' | 'ios'
    deviceName?: string
    appVersion?: string
  },
) {
  const existing = await PushToken.findOneAndUpdate(
    { token: input.token },
    {
      $set: {
        userId: new ObjectId(userId),
        platform: input.platform,
        deviceName: input.deviceName ?? '',
        appVersion: input.appVersion ?? '',
        lastSeenAt: new Date(),
      },
    },
    { upsert: true, returnDocument: 'after' },
  ).lean()
  return {
    id: String(existing?._id ?? ''),
    platform: existing?.platform ?? input.platform,
    deviceName: existing?.deviceName ?? '',
  }
}

export async function removePushToken(userId: string, token: string) {
  await PushToken.deleteOne({ userId: new ObjectId(userId), token })
  return { removed: true }
}

export async function removePushTokenForSession(userId: string, token: string | undefined) {
  if (!token) return
  await PushToken.deleteOne({ userId: new ObjectId(userId), token }).catch(() => undefined)
}

export type PushImportance = 'normal' | 'high'

export interface PushNotificationInput {
  title: string
  body: string
  data: Record<string, string>
  importance?: PushImportance
}

export function buildExpoPushMessage(
  token: string,
  input: PushNotificationInput,
) {
  const important = input.importance === 'high'
  return {
    to: token,
    sound: 'default',
    title: input.title,
    subtitle: important ? 'Important alert' : undefined,
    body: input.body || input.title,
    data: input.data,
    priority: 'high',
    channelId: important ? PUSH_CHANNEL_IMPORTANT : PUSH_CHANNEL_DEFAULT,
  }
}

export interface PushDeliveryError {
  code: string
  message: string
}

export interface PushDeliverySummary {
  sent: number
  failed: number
  skipped: boolean
  errors: PushDeliveryError[]
}

export async function sendExpoPushMessages(
  messages: Array<ReturnType<typeof buildExpoPushMessage>>,
  options: { accessToken?: string } = {},
): Promise<PushDeliverySummary> {
  const summary: PushDeliverySummary = { sent: 0, failed: 0, skipped: false, errors: [] }
  if (messages.length === 0) return summary
  if (process.env.MMC_DISABLE_PUSH === '1' || process.env.NODE_ENV === 'test') {
    summary.skipped = true
    return summary
  }

  const accessToken = options.accessToken ?? process.env.EXPO_ACCESS_TOKEN ?? ''
  for (let index = 0; index < messages.length; index += PUSH_CHUNK_SIZE) {
    const chunk = messages.slice(index, index + PUSH_CHUNK_SIZE)
    try {
      const response = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify(chunk),
        signal: AbortSignal.timeout(8_000),
      })
      if (!response.ok) {
        const detail = (await response.text().catch(() => '')).slice(0, 200)
        summary.failed += chunk.length
        const error = {
          code: `HTTP_${response.status}`,
          message: detail || response.statusText || 'Expo push request failed.',
        }
        summary.errors.push(error)
        console.error('Expo push request failed.', { status: response.status, detail: error.message })
        continue
      }
      const payload = (await response.json().catch(() => null)) as {
        data?: Array<{
          status?: string
          message?: string
          details?: { error?: string }
        }>
      } | null
      const tickets = Array.isArray(payload?.data) ? payload.data : null
      if (!tickets) {
        summary.sent += chunk.length
        continue
      }
      const unregisteredTokens: string[] = []
      tickets.forEach((ticket, ticketIndex) => {
        if (ticket?.status === 'error') {
          const code = ticket.details?.error ?? 'PUSH_ERROR'
          const message = ticket.message ?? 'Push ticket failed.'
          summary.failed += 1
          summary.errors.push({ code, message })
          if (code === 'DeviceNotRegistered') {
            const token = chunk[ticketIndex]?.to
            if (token) unregisteredTokens.push(token)
          }
        } else {
          summary.sent += 1
        }
      })
      if (summary.errors.length > 0) {
        const uniqueErrors = [...new Map(summary.errors.map((error) => [`${error.code}:${error.message}`, error])).values()]
        console.error('Expo push ticket errors.', { errors: uniqueErrors.slice(0, 5) })
      }
      if (unregisteredTokens.length > 0) {
        await PushToken.deleteMany({ token: { $in: unregisteredTokens } }).catch(() => undefined)
      }
    } catch (error: any) {
      summary.failed += chunk.length
      const message = error?.name === 'TimeoutError' ? 'Push request timed out.' : 'Could not reach Expo push service.'
      summary.errors.push({ code: error?.name ?? 'NETWORK_ERROR', message })
      console.error('Expo push request error.', { code: error?.name ?? 'NETWORK_ERROR' })
    }
  }
  return summary
}

export async function sendTestPushForUser(userId: string) {
  if (!ObjectId.isValid(userId)) {
    throw new AppError('No registered push device for this account.', {
      status: 400,
      code: 'NO_DEVICE',
    })
  }
  const tokens = await PushToken.find({ userId: new ObjectId(userId) })
    .select('token')
    .lean()
  if (tokens.length === 0) {
    throw new AppError('No registered push device for this account.', {
      status: 400,
      code: 'NO_DEVICE',
    })
  }
  const messages = tokens.map((entry: any) =>
    buildExpoPushMessage(entry.token, {
      title: 'Test alert',
      body: 'Push notifications are working. Quote alerts will vibrate and sound like this.',
      importance: 'high',
      data: {
        notificationId: '',
        type: 'test',
        link: '',
        entityType: '',
        entityId: '',
        importance: 'high',
      },
    }),
  )
  const summary = await sendExpoPushMessages(messages)
  return {
    tokenCount: tokens.length,
    sent: summary.sent,
    failed: summary.failed,
    skipped: summary.skipped,
    errors: summary.errors,
  }
}

export async function sendPushForNotifications(
  notifications: any[],
  options: { accessToken?: string } = {},
) {
  if (notifications.length === 0) return

  const byUser = new Map<string, any>()
  for (const notification of notifications) {
    const userId = String(notification.userId)
    if (!byUser.has(userId)) byUser.set(userId, notification)
  }
  const userIds = [...byUser.keys()].filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id))
  if (userIds.length === 0) return

  const tokens = await PushToken.find({ userId: { $in: userIds } })
    .select('userId token')
    .lean()
  if (tokens.length === 0) return

  const messages: Array<ReturnType<typeof buildExpoPushMessage>> = []
  for (const entry of tokens as any[]) {
    const notification = byUser.get(String(entry.userId))
    if (!notification) continue
    const importance: PushImportance = notification.importance === 'high' ? 'high' : 'normal'
    messages.push(
      buildExpoPushMessage(entry.token, {
        title: notification.title,
        body: notification.body ?? '',
        importance,
        data: {
          notificationId: String(notification._id),
          type: notification.type ?? '',
          link: notification.link ?? '',
          entityType: notification.entityType ?? '',
          entityId: notification.entityId ?? '',
          importance,
        },
      }),
    )
  }

  await sendExpoPushMessages(messages, options)
}
