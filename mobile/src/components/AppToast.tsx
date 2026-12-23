import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useNotifications } from '@/notifications/NotificationsContext'
import { resolveNotificationRoute } from '@/notifications/routing'
import { colors, shadows } from '@/theme/colors'

export function AppToast() {
  const { toast, dismissToast, markRead } = useNotifications()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  if (!toast) return null

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 8 }]}>
      <Pressable
        accessibilityRole="button"
        style={styles.toast}
        onPress={() => {
          const notification = toast
          dismissToast()
          if (!notification.readAt) void markRead(notification.id)
          router.push(resolveNotificationRoute(notification.link) as any)
        }}
      >
        <View style={styles.iconWrap}>
          <Ionicons name="notifications" size={18} color={colors.ink} />
        </View>
        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={2}>
            {toast.title}
          </Text>
          {toast.body ? (
            <Text style={styles.text} numberOfLines={2}>
              {toast.body}
            </Text>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss notification"
          onPress={(event) => {
            event.stopPropagation()
            dismissToast()
          }}
          style={styles.close}
        >
          <Ionicons name="close" size={16} color={colors.steel} />
        </Pressable>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 100,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    ...shadows.lift,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1 },
  title: { fontSize: 14, fontWeight: '700', color: colors.ink, lineHeight: 19 },
  text: { marginTop: 2, fontSize: 12, color: colors.steel, lineHeight: 17 },
  close: { padding: 4 },
})
