import Constants from 'expo-constants'
import * as Device from 'expo-device'
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import {
  PUSH_CHANNEL_DEFAULT,
  PUSH_CHANNEL_IMPORTANT,
  PUSH_VIBRATION_PATTERN,
} from '@mmc/shared'
import { apiFetch } from '@/api/client'
import { deleteStoredValue, getStoredValue, setStoredValue } from '@/lib/storage'

export const PUSH_TOKEN_KEY = 'mmc_mobile_push_token'
export const DEFAULT_CHANNEL_ID = PUSH_CHANNEL_DEFAULT
export const IMPORTANT_CHANNEL_ID = PUSH_CHANNEL_IMPORTANT
const IMPORTANT_LIGHT_COLOR = '#f4c542'

export type PushRegistrationStatus =
  | 'registered'
  | 'denied'
  | 'unavailable'
  | 'not-configured'
  | 'error'

export interface PushRegistrationResult {
  status: PushRegistrationStatus
  token: string | null
}

export interface LocalNotificationInput {
  id: string
  type: string
  title: string
  body: string
  link: string
  entityType: string
  entityId: string
}

export function configureNotificationHandler() {
  if (Platform.OS === 'web') return
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const data = (notification.request.content.data ?? {}) as Record<string, unknown>
      const important = data.importance === 'high'
      return {
        shouldShowBanner: important,
        shouldShowList: important,
        shouldPlaySound: important,
        shouldSetBadge: false,
      }
    },
  })
}

export async function ensureNotificationChannels() {
  if (Platform.OS !== 'android') return
  try {
    await Notifications.setNotificationChannelAsync(DEFAULT_CHANNEL_ID, {
      name: 'MMC Ops notifications',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: IMPORTANT_LIGHT_COLOR,
    })
    await Notifications.setNotificationChannelAsync(IMPORTANT_CHANNEL_ID, {
      name: 'Quote alerts',
      description: 'New quote requests and direct assignments',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: PUSH_VIBRATION_PATTERN,
      lightColor: IMPORTANT_LIGHT_COLOR,
      sound: 'default',
      enableVibrate: true,
    })
  } catch {
    // Channel setup is not supported in every runtime (for example Expo Go web).
  }
}

export async function presentLocalNotification(
  notification: LocalNotificationInput,
): Promise<boolean> {
  if (Platform.OS === 'web') return false
  try {
    await ensureNotificationChannels()
    const current = await Notifications.getPermissionsAsync()
    if (current.status !== 'granted') return false
    await Notifications.scheduleNotificationAsync({
      content: {
        title: notification.title,
        subtitle: 'Important alert',
        body: notification.body || notification.title,
        sound: 'default',
        vibrate: PUSH_VIBRATION_PATTERN,
        priority: 'max',
        data: {
          notificationId: notification.id,
          type: notification.type,
          link: notification.link,
          entityType: notification.entityType,
          entityId: notification.entityId,
          importance: 'high',
        },
      },
      trigger:
        Platform.OS === 'android'
          ? ({ channelId: IMPORTANT_CHANNEL_ID } as Notifications.NotificationTriggerInput)
          : null,
    })
    return true
  } catch {
    return false
  }
}

export async function getStoredPushToken(): Promise<string | null> {
  return getStoredValue(PUSH_TOKEN_KEY)
}

export async function clearLocalPushState() {
  await deleteStoredValue(PUSH_TOKEN_KEY)
  if (Platform.OS === 'web') return
  try {
    await Notifications.setBadgeCountAsync(0)
    await Notifications.dismissAllNotificationsAsync()
  } catch {
    // Notification APIs may be unavailable in some environments.
  }
}

export async function registerForPushNotifications(): Promise<PushRegistrationResult> {
  if (Platform.OS === 'web') {
    return { status: 'unavailable', token: null }
  }

  try {
    await ensureNotificationChannels()

    const current = await Notifications.getPermissionsAsync()
    let permissionStatus = current.status
    if (permissionStatus !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync()
      permissionStatus = requested.status
    }
    if (permissionStatus !== 'granted') {
      return { status: 'denied', token: null }
    }

    if (!Device.isDevice) {
      return { status: 'unavailable', token: null }
    }

    const projectId =
      (Constants.expoConfig?.extra as any)?.eas?.projectId ??
      (Constants as any).easConfig?.projectId
    if (!projectId || String(projectId).startsWith('REPLACE_WITH')) {
      return { status: 'not-configured', token: null }
    }

    const expoToken = await Notifications.getExpoPushTokenAsync({ projectId })
    const token = expoToken.data
    await setStoredValue(PUSH_TOKEN_KEY, token)
    await apiFetch('/devices', {
      method: 'POST',
      body: {
        token,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        deviceName: Device.modelName ?? undefined,
        appVersion: Constants.expoConfig?.version ?? undefined,
      },
    })
    return { status: 'registered', token }
  } catch {
    return { status: 'error', token: null }
  }
}
