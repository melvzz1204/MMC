import { useCallback, useState } from 'react'
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import type { AdminNotification } from '@/api/types'
import { useNotifications } from '@/notifications/NotificationsContext'
import { resolveNotificationRoute } from '@/notifications/routing'
import { ScreenHeader } from '@/components/ScreenHeader'
import { Button, EmptyState, ErrorState, LoadingState, Screen } from '@/components/ui'
import { relativeTime } from '@/lib/format'
import { colors, shadows } from '@/theme/colors'

const iconByType: Record<string, keyof typeof Ionicons.glyphMap> = {
  'lead.created': 'document-text-outline',
  'lead.assigned': 'person-add-outline',
  'lead.converted': 'briefcase-outline',
  'project.assigned': 'briefcase-outline',
  'project.member_added': 'people-outline',
  'project.stage': 'git-branch-outline',
  'task.assigned': 'checkbox-outline',
  'team.joined': 'people-outline',
}

export default function NotificationsScreen() {
  const {
    notifications,
    unreadCount,
    loading,
    error,
    markRead,
    markAllRead,
    removeNotification,
    refresh,
  } = useNotifications()
  const router = useRouter()
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const [refreshing, setRefreshing] = useState(false)

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    try {
      await refresh()
    } finally {
      setRefreshing(false)
    }
  }, [refresh])

  const visible =
    filter === 'unread' ? notifications.filter((item) => !item.readAt) : notifications

  return (
    <Screen>
      <ScreenHeader
        title="Alerts"
        subtitle={
          unreadCount > 0
            ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'}`
            : 'Live operations updates'
        }
        showBell={false}
      />

      <View style={styles.toolbar}>
        <View style={styles.filterRow}>
          <Pressable
            onPress={() => setFilter('all')}
            style={[styles.filterChip, filter === 'all' && styles.filterChipActive]}
          >
            <Text style={[styles.filterText, filter === 'all' && styles.filterTextActive]}>
              All
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setFilter('unread')}
            style={[styles.filterChip, filter === 'unread' && styles.filterChipActive]}
          >
            <Text style={[styles.filterText, filter === 'unread' && styles.filterTextActive]}>
              Unread {unreadCount > 0 ? unreadCount : ''}
            </Text>
          </Pressable>
        </View>
        <Button
          label="Mark all read"
          variant="ghost"
          compact
          disabled={unreadCount === 0}
          onPress={() => void markAllRead()}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={colors.blue}
          />
        }
      >
        {loading && notifications.length === 0 ? (
          <LoadingState />
        ) : error && notifications.length === 0 ? (
          <ErrorState message={error} onRetry={() => void refresh()} />
        ) : visible.length === 0 ? (
          <EmptyState
            title={filter === 'unread' ? 'Nothing unread' : 'No notifications'}
          />
        ) : (
          visible.map((notification) => (
            <NotificationCard
              key={notification.id}
              notification={notification}
              onPress={() => {
                if (!notification.readAt) void markRead(notification.id)
                router.push(resolveNotificationRoute(notification.link) as any)
              }}
              onRemove={() => void removeNotification(notification.id)}
            />
          ))
        )}
      </ScrollView>
    </Screen>
  )
}

function NotificationCard({
  notification,
  onPress,
  onRemove,
}: {
  notification: AdminNotification
  onPress: () => void
  onRemove: () => void
}) {
  const unread = !notification.readAt
  const iconName = iconByType[notification.type] ?? 'notifications-outline'
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        unread && styles.cardUnread,
        pressed && { opacity: 0.85 },
      ]}
    >
      <View style={[styles.iconBox, unread && styles.iconBoxUnread]}>
        <Ionicons name={iconName} size={18} color={unread ? colors.blue : colors.steel} />
      </View>
      <View style={styles.cardBody}>
        {notification.importance === 'high' ? (
          <View style={styles.importantBadge}>
            <Ionicons name="alert-circle" size={11} color={colors.ink} />
            <Text style={styles.importantText}>Important</Text>
          </View>
        ) : null}
        <Text style={[styles.cardTitle, unread && styles.cardTitleUnread]} numberOfLines={2}>
          {notification.title}
        </Text>
        {notification.body ? (
          <Text style={styles.cardText} numberOfLines={2}>
            {notification.body}
          </Text>
        ) : null}
        <Text style={styles.cardTime}>{relativeTime(notification.createdAt)}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Delete notification"
        onPress={(event) => {
          event.stopPropagation()
          onRemove()
        }}
        hitSlop={8}
        style={styles.deleteButton}
      >
        <Ionicons name="trash-outline" size={16} color={colors.steel} />
      </Pressable>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  filterChipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  filterText: {
    fontSize: 10.5,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    color: colors.steel,
  },
  filterTextActive: { color: colors.white },
  content: { paddingHorizontal: 16, paddingBottom: 32 },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    backgroundColor: colors.white,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    marginBottom: 10,
    ...shadows.card,
  },
  cardUnread: { borderColor: 'rgba(20,104,196,0.28)', backgroundColor: '#f7fbff' },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxUnread: { backgroundColor: colors.blueSoft },
  cardBody: { flex: 1 },
  importantBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    backgroundColor: colors.gold,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginBottom: 5,
  },
  importantText: {
    fontSize: 9,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: colors.ink,
  },
  cardTitle: { fontSize: 14, fontWeight: '600', color: colors.steel, lineHeight: 19 },
  cardTitleUnread: { fontWeight: '800', color: colors.ink },
  cardText: { marginTop: 2, fontSize: 12, lineHeight: 17, color: colors.steel },
  cardTime: {
    marginTop: 4,
    fontSize: 10.5,
    fontWeight: '600',
    color: 'rgba(82,99,116,0.8)',
  },
  deleteButton: { padding: 5 },
})
