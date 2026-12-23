import { Types } from 'mongoose'
import { PushToken } from '../db/models'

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
    channelId: important ? 'important' : 'default',
  }
}

export async function sendExpoPushMessages(
  messages: Array<ReturnType<typeof buildExpoPushMessage>>,
  options: { accessToken?: string } = {},
) {
  if (messages.length === 0) return
  if (process.env.MMC_DISABLE_PUSH === '1' || process.env.NODE_ENV === 'test') return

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
      if (!response.ok) continue
      const payload = (await response.json().catch(() => null)) as {
        data?: Array<{ status?: string; details?: { error?: string } }>
      } | null
      const tickets = Array.isArray(payload?.data) ? payload.data : []
      const unregisteredTokens: string[] = []
      tickets.forEach((ticket, ticketIndex) => {
        if (ticket?.status === 'error' && ticket?.details?.error === 'DeviceNotRegistered') {
          const token = chunk[ticketIndex]?.to
          if (token) unregisteredTokens.push(token)
        }
      })
      if (unregisteredTokens.length > 0) {
        await PushToken.deleteMany({ token: { $in: unregisteredTokens } }).catch(() => undefined)
      }
    } catch {
      // Push delivery is best-effort; notifications remain stored for the inbox.
    }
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
