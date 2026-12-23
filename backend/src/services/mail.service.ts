import nodemailer, { type Transporter } from 'nodemailer'
import type { SmtpConfig } from '../config/env'

const SERVICE_LABELS: Record<string, string> = {
  'design-build': 'Design & Build',
  renovation: 'House & Building Renovation',
  'fit-out': 'General Fit-Out Works',
  'engineering-inspection': 'Engineering Services & Site Inspection',
  'supervision-management': 'Project Supervision & Management',
  'quantity-survey': 'Quantity Survey & Cost Estimates',
  'not-sure': 'Not sure yet',
}

const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (character) => HTML_ENTITIES[character] ?? character)
}

export interface DailyDigestPayload {
  dateLabel: string
  newLeads: number
  uncontactedLeads: number
  overdueFollowUps: number
  overdueTasks: number
  projectsNeedingUpdate: number
  highlights: string[]
}

export interface MailService {
  enabled: boolean
  sendQuoteNotification(lead: any): Promise<{ sent: boolean }>
  sendInviteEmail(input: {
    to: string
    fullName: string
    roleLabel: string
    invitedByName: string
    inviteUrl: string
  }): Promise<{ sent: boolean }>
  sendPasswordResetEmail(input: {
    to: string
    fullName: string
    resetUrl: string
  }): Promise<{ sent: boolean }>
  sendDailyDigest(input: {
    to: string
    fullName: string
    digest: DailyDigestPayload
  }): Promise<{ sent: boolean }>
}

function wrapHtml(title: string, intro: string, body: string): string {
  return `
  <div style="font-family: Arial, Helvetica, sans-serif; color: #091a2a; line-height: 1.6; max-width: 640px;">
    <div style="height: 6px; background: #f4c542; border-radius: 3px; margin-bottom: 20px;"></div>
    <p style="font-size: 12px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #0b5cad; margin: 0 0 8px;">M.M. Carpio Construction Services</p>
    <h1 style="font-size: 24px; margin: 0 0 12px; color: #091a2a;">${escapeHtml(title)}</h1>
    <p style="margin: 0 0 18px; color: #4e5d6b;">${escapeHtml(intro)}</p>
    ${body}
    <p style="margin-top: 24px; font-size: 12px; color: #7b8794;">This is an automated message from the MMC operations system.</p>
  </div>`
}

export function createMailService({
  smtp,
  logger = console,
}: {
  smtp: SmtpConfig
  logger?: Pick<Console, 'error'>
}): MailService {
  const enabled = Boolean(smtp.host && smtp.from)
  if (!enabled) {
    return {
      enabled: false,
      async sendQuoteNotification() {
        return { sent: false }
      },
      async sendInviteEmail() {
        return { sent: false }
      },
      async sendPasswordResetEmail() {
        return { sent: false }
      },
      async sendDailyDigest() {
        return { sent: false }
      },
    }
  }

  let transporter: Transporter
  try {
    transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: Boolean(smtp.secure),
      auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
    })
  } catch (error: any) {
    logger.error(`Email notifications are disabled: ${error?.message ?? 'transport error'}`)
    return {
      enabled: false,
      async sendQuoteNotification() {
        return { sent: false }
      },
      async sendInviteEmail() {
        return { sent: false }
      },
      async sendPasswordResetEmail() {
        return { sent: false }
      },
      async sendDailyDigest() {
        return { sent: false }
      },
    }
  }

  return {
    enabled: true,
    async sendQuoteNotification(lead: any) {
      if (!smtp.notifyTo) return { sent: false }
      const serviceLabel = SERVICE_LABELS[lead.serviceId] ?? lead.serviceId
      const text = [
        'New quote request received from the M.M. Carpio Construction Services website.',
        '',
        `Name: ${lead.fullName}`,
        `Email: ${lead.email}`,
        `Phone: ${lead.phone}`,
        `Service: ${serviceLabel}`,
        `Project location: ${lead.location}`,
        '',
        'Project details:',
        lead.message,
        '',
        `Lead reference: ${lead.publicId}`,
        `Received at: ${new Date(lead.createdAt).toISOString()}`,
      ].join('\n')

      const rows = [
        ['Name', lead.fullName],
        ['Email', lead.email],
        ['Phone', lead.phone],
        ['Service', serviceLabel],
        ['Project location', lead.location],
        ['Source', lead.source],
        ['Reference', lead.publicId],
        ['Received', new Date(lead.createdAt).toISOString()],
      ]
        .map(
          ([label, value]) =>
            `<tr><th align="left" style="padding:6px 12px 6px 0; color:#4e5d6b; font-weight:600;">${escapeHtml(label)}</th><td style="padding:6px 0;">${escapeHtml(value)}</td></tr>`,
        )
        .join('')

      const html = wrapHtml(
        'New quote request',
        'A new quote request was submitted through the public website.',
        `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse; width:100%;">${rows}</table>
         <h2 style="font-size:16px; margin:24px 0 8px;">Project details</h2>
         <div style="white-space:pre-line; border-left:3px solid #f4c542; padding-left:12px;">${escapeHtml(lead.message)}</div>`,
      )

      await transporter.sendMail({
        from: smtp.from,
        to: smtp.notifyTo,
        replyTo: lead.email,
        subject: `New quote request: ${serviceLabel} for ${lead.fullName}`,
        text,
        html,
      })
      return { sent: true }
    },

    async sendInviteEmail({ to, fullName, roleLabel, invitedByName, inviteUrl }) {
      const text = [
        `Hello ${fullName},`,
        '',
        `${invitedByName} invited you to the M.M. Carpio Construction Services operations dashboard as ${roleLabel}.`,
        '',
        `Set your password and activate your account: ${inviteUrl}`,
        '',
        'This link expires in 72 hours. If you were not expecting this invitation, you can ignore this email.',
      ].join('\n')
      const html = wrapHtml(
        'You have been invited',
        `${invitedByName} invited you to join the operations dashboard as ${roleLabel}.`,
        `<p style="margin:0 0 20px;"><a href="${escapeHtml(inviteUrl)}" style="display:inline-block; background:#f4c542; color:#091a2a; font-weight:700; text-decoration:none; padding:12px 20px; border-radius:8px;">Activate your account</a></p>
         <p style="font-size:13px; color:#4e5d6b;">Or paste this link into your browser:<br><span style="word-break:break-all;">${escapeHtml(inviteUrl)}</span></p>
         <p style="font-size:13px; color:#4e5d6b;">This link expires in 72 hours.</p>`,
      )
      await transporter.sendMail({
        from: smtp.from,
        to,
        subject: 'You are invited to the MMC operations dashboard',
        text,
        html,
      })
      return { sent: true }
    },

    async sendPasswordResetEmail({ to, fullName, resetUrl }) {
      const text = [
        `Hello ${fullName},`,
        '',
        'We received a request to reset your M.M. Carpio Construction Services dashboard password.',
        '',
        `Reset your password: ${resetUrl}`,
        '',
        'This link expires in 30 minutes and can be used once. If you did not request this, you can ignore this email.',
      ].join('\n')
      const html = wrapHtml(
        'Reset your password',
        'We received a request to reset your dashboard password.',
        `<p style="margin:0 0 20px;"><a href="${escapeHtml(resetUrl)}" style="display:inline-block; background:#f4c542; color:#091a2a; font-weight:700; text-decoration:none; padding:12px 20px; border-radius:8px;">Reset password</a></p>
         <p style="font-size:13px; color:#4e5d6b;">Or paste this link into your browser:<br><span style="word-break:break-all;">${escapeHtml(resetUrl)}</span></p>
         <p style="font-size:13px; color:#4e5d6b;">This link expires in 30 minutes and can be used once.</p>`,
      )
      await transporter.sendMail({
        from: smtp.from,
        to,
        subject: 'Reset your MMC dashboard password',
        text,
        html,
      })
      return { sent: true }
    },

    async sendDailyDigest({ to, fullName, digest }) {
      const lines = [
        `Hello ${fullName},`,
        '',
        `Operations snapshot for ${digest.dateLabel}:`,
        `- New leads: ${digest.newLeads}`,
        `- Leads not yet contacted: ${digest.uncontactedLeads}`,
        `- Overdue follow-ups: ${digest.overdueFollowUps}`,
        `- Overdue tasks: ${digest.overdueTasks}`,
        `- Projects needing an update: ${digest.projectsNeedingUpdate}`,
        '',
        ...digest.highlights.map((line) => `- ${line}`),
        '',
        'Open the dashboard to review your work queue.',
      ]
      const body = `<ul style="padding-left:20px; margin:0 0 16px; color:#091a2a;">${digest.highlights
        .map((line) => `<li style="margin-bottom:6px;">${escapeHtml(line)}</li>`)
        .join('')}</ul>`
      const html = wrapHtml(
        `Daily operations snapshot - ${digest.dateLabel}`,
        `New leads: ${digest.newLeads}. Not yet contacted: ${digest.uncontactedLeads}. Overdue follow-ups: ${digest.overdueFollowUps}. Overdue tasks: ${digest.overdueTasks}. Projects needing an update: ${digest.projectsNeedingUpdate}.`,
        body,
      )
      await transporter.sendMail({
        from: smtp.from,
        to,
        subject: `MMC daily operations snapshot - ${digest.dateLabel}`,
        text: lines.join('\n'),
        html,
      })
      return { sent: true }
    },
  }
}
