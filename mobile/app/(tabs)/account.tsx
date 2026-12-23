import { useState } from 'react'
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import Constants from 'expo-constants'
import { Ionicons } from '@expo/vector-icons'
import { ROLE_LABELS, type Role } from '@mmc/shared'
import { useAuth } from '@/auth/AuthContext'
import { useNotifications } from '@/notifications/NotificationsContext'
import { ScreenHeader } from '@/components/ScreenHeader'
import { Button, Card, Screen } from '@/components/ui'
import { initials } from '@/lib/format'
import { colors } from '@/theme/colors'

const pushStatusCopy: Record<string, string> = {
  idle: 'Checking device support...',
  registered: 'Enabled on this device.',
  denied: 'Permission denied in device settings.',
  unavailable: 'Remote push requires a physical device. Important alerts still show while the app is active.',
  'not-configured': 'Add an EAS project ID for background push. Important alerts still show while the app is active.',
  error: 'Could not register this device.',
}

const pushStatusColors: Record<string, string> = {
  registered: colors.success,
  denied: colors.danger,
  error: colors.danger,
  'not-configured': colors.warning,
  unavailable: colors.warning,
  idle: colors.steel,
}

export default function AccountScreen() {
  const { user, logout } = useAuth()
  const { pushStatus, enablePush } = useNotifications()
  const [signingOut, setSigningOut] = useState(false)
  const [enablingPush, setEnablingPush] = useState(false)

  if (!user) return null

  function performSignOut() {
    setSigningOut(true)
    void logout().finally(() => setSigningOut(false))
  }

  function handleLogout() {
    if (Platform.OS === 'web') {
      const confirmFn = (globalThis as { confirm?: (message: string) => boolean }).confirm
      if (confirmFn && !confirmFn('Sign out of MMC Ops on this device?')) return
      performSignOut()
      return
    }
    Alert.alert('Sign out', 'Sign out of MMC Ops on this device?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: performSignOut,
      },
    ])
  }

  async function handleEnablePush() {
    setEnablingPush(true)
    try {
      await enablePush()
    } finally {
      setEnablingPush(false)
    }
  }

  return (
    <Screen>
      <ScreenHeader title="Account" subtitle="Profile, alerts & security" showBell={false} />

      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(user.fullName)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{user.fullName}</Text>
            <Text style={styles.email}>{user.email}</Text>
            <Text style={styles.role}>{ROLE_LABELS[user.role as Role] ?? user.role}</Text>
          </View>
        </Card>

        <Text style={styles.sectionLabel}>Push notifications</Text>
        <Card style={styles.pushCard}>
          <View
            style={[
              styles.pushDot,
              { backgroundColor: pushStatusColors[pushStatus] ?? colors.steel },
            ]}
          />
          <Text style={styles.pushStatus}>
            {pushStatusCopy[pushStatus] ?? pushStatusCopy.idle}
          </Text>
          {pushStatus !== 'unavailable' ? (
            <Button
              label={pushStatus === 'registered' ? 'Refresh' : 'Enable'}
              variant="outline"
              compact
              loading={enablingPush}
              onPress={() => void handleEnablePush()}
            />
          ) : null}
        </Card>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sign out"
          disabled={signingOut}
          onPress={handleLogout}
          style={({ pressed }) => [
            styles.signOut,
            pressed && { opacity: 0.85 },
            signingOut && { opacity: 0.5 },
          ]}
        >
          <Ionicons name="log-out-outline" size={18} color={colors.danger} />
          <Text style={styles.signOutText}>{signingOut ? 'Signing out...' : 'Sign out'}</Text>
        </Pressable>

        <Text style={styles.version}>MMC Ops · v{Constants.expoConfig?.version ?? '1.0.0'}</Text>
      </ScrollView>
    </Screen>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 36 },
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 24, padding: 16 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.gold,
    borderWidth: 3,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 18, fontWeight: '900', color: colors.ink },
  name: { fontSize: 18, fontWeight: '800', color: colors.ink, letterSpacing: -0.2 },
  email: { marginTop: 2, fontSize: 12.5, color: colors.steel },
  role: {
    alignSelf: 'flex-start',
    marginTop: 6,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.blueDeep,
    backgroundColor: colors.blueSoft,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: 'hidden',
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.steel,
    marginBottom: 8,
  },
  pushCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 22,
  },
  pushDot: { width: 8, height: 8, borderRadius: 4 },
  pushStatus: { flex: 1, fontSize: 12.5, color: colors.steel, lineHeight: 18 },
  signOut: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    backgroundColor: colors.dangerBg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  signOutText: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.danger,
  },
  version: {
    marginTop: 20,
    fontSize: 11,
    color: colors.steel,
    textAlign: 'center',
  },
})
