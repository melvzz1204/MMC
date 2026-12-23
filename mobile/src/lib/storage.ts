import { Platform } from 'react-native'
import * as SecureStore from 'expo-secure-store'

const isWeb = Platform.OS === 'web'

function webStorage(): Storage | null {
  try {
    const candidate = (globalThis as any).localStorage
    return candidate ?? null
  } catch {
    return null
  }
}

export async function getStoredValue(key: string): Promise<string | null> {
  if (isWeb) {
    try {
      return webStorage()?.getItem(key) ?? null
    } catch {
      return null
    }
  }
  try {
    return await SecureStore.getItemAsync(key)
  } catch {
    return null
  }
}

export async function setStoredValue(key: string, value: string): Promise<void> {
  if (isWeb) {
    const storage = webStorage()
    if (!storage) throw new Error('Browser storage is unavailable.')
    storage.setItem(key, value)
    return
  }
  await SecureStore.setItemAsync(key, value)
}

export async function deleteStoredValue(key: string): Promise<void> {
  if (isWeb) {
    try {
      webStorage()?.removeItem(key)
    } catch {
      // Ignore storage access errors.
    }
    return
  }
  await SecureStore.deleteItemAsync(key).catch(() => undefined)
}
