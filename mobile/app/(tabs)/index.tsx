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
import { useQuery } from '@tanstack/react-query'
import { apiFetch, ApiError } from '@/api/client'
import type { HomeSummary } from '@/api/types'
import { useAuth } from '@/auth/AuthContext'
import { NotificationBell } from '@/components/ScreenHeader'
import { LeadCard } from '@/components/LeadCard'
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
} from '@/components/ui'
import {
  formatCompactDuration,
  formatHeaderDate,
  formatNumber,
  relativeTime,
} from '@/lib/format'
import { useNotifications } from '@/notifications/NotificationsContext'
import { resolveNotificationRoute } from '@/notifications/routing'
import { colors } from '@/theme/colors'

type IconName = keyof typeof Ionicons.glyphMap
type ChipTone = 'blue' | 'navy' | 'gold' | 'red'

export default function HomeScreen() {
  const { user } = useAuth()
  const router = useRouter()
  const { notifications } = useNotifications()
  const [refreshing, setRefreshing] = useState(false)

  const query = useQuery({
    queryKey: ['mobile-home'],
    queryFn: () => apiFetch<HomeSummary>('/home?range=7d'),
  })

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    try {
      await query.refetch()
    } finally {
      setRefreshing(false)
    }
  }, [query])

  const data = query.data
  const firstName = user?.fullName.trim().split(/\s+/)[0] ?? ''
  const kpis = data?.kpis
  const recentUnread = notifications.find((item) => !item.readAt)
  const hasAlerts =
    (kpis?.overdueFollowUps ?? 0) > 0 ||
    (kpis?.uncontactedLeads ?? 0) > 0 ||
    Boolean(recentUnread)

  return (
    <Screen>
      <View style={styles.topHeader}>
        <View style={styles.greetingWrap}>
          <Text style={styles.greeting} numberOfLines={1}>
            Hi, {firstName || 'there'}
          </Text>
          <Text style={styles.brandSub} numberOfLines={1}>
            MMC Construction Services
          </Text>
        </View>
        <NotificationBell />
      </View>

      {query.isLoading ? (
        <View style={styles.padded}>
          <LoadingState label="Loading overview..." />
        </View>
      ) : query.isError ? (
        <View style={styles.padded}>
          <ErrorState
            message={
              query.error instanceof ApiError
                ? query.error.message
                : 'Could not load the overview.'
            }
            onRetry={() => void query.refetch()}
          />
        </View>
      ) : data && kpis ? (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void onRefresh()}
              tintColor={colors.blue}
              colors={[colors.blue]}
            />
          }
        >
          <View style={styles.dateRow}>
            <Text style={styles.dateText}>{formatHeaderDate()}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/(tabs)/quotes')}
              style={({ pressed }) => [styles.primaryCta, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.primaryCtaText}>All Quotes</Text>
              <Ionicons name="arrow-forward" size={14} color={colors.ink} />
            </Pressable>
          </View>

          <Card style={styles.healthCard}>
            <Text style={styles.eyebrow}>Pipeline health (7 days)</Text>
            <View style={styles.healthValueRow}>
              <Text style={styles.healthValue}>{formatNumber(kpis.newLeads)}</Text>
              <Text style={styles.healthUnit}>new quote requests</Text>
            </View>
            <Text style={styles.healthSub}>
              {formatNumber(kpis.openLeads)} open in pipeline ·{' '}
              {formatNumber(kpis.uncontactedLeads)} uncontacted
            </Text>
            <View style={styles.chipRow}>
              <MetricChip
                tone="blue"
                label={`${kpis.newLeads} New`}
                onPress={() => router.push('/(tabs)/quotes')}
              />
              <MetricChip
                tone="navy"
                label={`${kpis.openLeads} Open`}
                onPress={() => router.push('/(tabs)/quotes')}
              />
              <MetricChip
                tone="gold"
                label={`${kpis.uncontactedLeads} Uncontacted`}
                onPress={() => router.push('/(tabs)/quotes?filter=uncontacted')}
              />
              <MetricChip
                tone={kpis.overdueFollowUps > 0 ? 'red' : 'navy'}
                label={`${kpis.overdueFollowUps} Overdue`}
                onPress={() => router.push('/(tabs)/quotes?filter=overdue')}
              />
            </View>
          </Card>

          <Card style={styles.alertsCard}>
            <Text style={styles.eyebrow}>Today's follow-ups & alerts</Text>
            {hasAlerts ? (
              <View style={styles.alertList}>
                {kpis.overdueFollowUps > 0 ? (
                  <AlertRow
                    icon="alert-circle-outline"
                    tone="red"
                    title="Overdue follow-ups"
                    detail={`${kpis.overdueFollowUps} quote request${kpis.overdueFollowUps === 1 ? '' : 's'} need attention today`}
                    onPress={() => router.push('/(tabs)/quotes?filter=overdue')}
                  />
                ) : null}
                {kpis.uncontactedLeads > 0 ? (
                  <AlertRow
                    icon="time-outline"
                    tone="blue"
                    title="Uncontacted leads"
                    detail={`${kpis.uncontactedLeads} waiting · oldest ${formatCompactDuration(kpis.oldestUncontactedHours)}`}
                    onPress={() => router.push('/(tabs)/quotes?filter=uncontacted')}
                  />
                ) : null}
                {recentUnread ? (
                  <AlertRow
                    icon="notifications-outline"
                    tone="gold"
                    title={recentUnread.title}
                    detail={`${relativeTime(recentUnread.createdAt)}${recentUnread.body ? ` · ${recentUnread.body}` : ''}`}
                    onPress={() => {
                      router.push(resolveNotificationRoute(recentUnread.link) as any)
                    }}
                  />
                ) : null}
              </View>
            ) : (
              <View style={styles.caughtUpRow}>
                <View style={[styles.alertIcon, { backgroundColor: colors.successBg }]}>
                  <Ionicons name="checkmark-circle-outline" size={17} color={colors.success} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.alertTitle}>All caught up</Text>
                  <Text style={styles.alertDetail}>No overdue follow-ups or waiting leads.</Text>
                </View>
              </View>
            )}
          </Card>

          {data.website ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/(tabs)/analytics')}
              style={({ pressed }) => pressed && { opacity: 0.86 }}
            >
              <Card style={styles.websiteCard}>
                <View style={styles.cardHeadRow}>
                  <Text style={styles.eyebrow}>Website leads (last 7 days)</Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.steel} />
                </View>
                <View style={styles.websiteStats}>
                  <WebsiteStat
                    value={formatNumber(data.website.uniqueVisitors)}
                    label="Visitors"
                  />
                  <WebsiteStat
                    value={formatNumber(data.website.quoteSubmits)}
                    label="Quote Forms"
                  />
                  <WebsiteStat
                    value={formatNumber(data.website.ctaClicks)}
                    label="CTA Clicks"
                  />
                </View>
              </Card>
            </Pressable>
          ) : null}

          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>Latest quotes</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/(tabs)/quotes')}
              style={({ pressed }) => pressed && { opacity: 0.7 }}
            >
              <Text style={styles.sectionLink}>View all →</Text>
            </Pressable>
          </View>

          {data.latestLeads.length === 0 ? (
            <EmptyState
              title="No quote requests yet"
              description="New quote requests from the website will appear here."
            />
          ) : (
            data.latestLeads.map((lead) => (
              <LeadCard
                key={lead.id}
                lead={lead}
                showMessage={false}
                onPress={() => router.push(`/leads/${lead.id}`)}
              />
            ))
          )}
        </ScrollView>
      ) : null}
    </Screen>
  )
}

function MetricChip({
  tone,
  label,
  onPress,
}: {
  tone: ChipTone
  label: string
  onPress: () => void
}) {
  const palette = {
    blue: { bg: 'rgba(20,104,196,0.10)', dot: colors.blue, text: colors.blueDeep },
    navy: { bg: 'rgba(10,31,52,0.07)', dot: colors.ink, text: colors.ink },
    gold: { bg: 'rgba(244,183,64,0.22)', dot: '#d29216', text: colors.ink },
    red: { bg: colors.dangerBg, dot: colors.danger, text: colors.danger },
  }[tone]
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.metricChip,
        { backgroundColor: palette.bg },
        pressed && { opacity: 0.75 },
      ]}
    >
      <View style={[styles.metricDot, { backgroundColor: palette.dot }]} />
      <Text style={[styles.metricChipText, { color: palette.text }]}>{label}</Text>
    </Pressable>
  )
}

function AlertRow({
  icon,
  tone,
  title,
  detail,
  onPress,
}: {
  icon: IconName
  tone: 'red' | 'blue' | 'gold'
  title: string
  detail: string
  onPress: () => void
}) {
  const palette = {
    red: { bg: colors.dangerBg, color: colors.danger },
    blue: { bg: colors.blueSoft, color: colors.blue },
    gold: { bg: 'rgba(244,183,64,0.22)', color: colors.warning },
  }[tone]
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.alertRow, pressed && { opacity: 0.75 }]}
    >
      <View style={[styles.alertIcon, { backgroundColor: palette.bg }]}>
        <Ionicons name={icon} size={17} color={palette.color} />
      </View>
      <View style={styles.alertBody}>
        <Text style={styles.alertTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.alertDetail} numberOfLines={1}>
          {detail}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={15} color={colors.steel} />
    </Pressable>
  )
}

function WebsiteStat({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.websiteStat}>
      <Text style={styles.websiteValue}>{value}</Text>
      <Text style={styles.websiteLabel}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  padded: { paddingHorizontal: 16 },
  content: { paddingHorizontal: 16, paddingBottom: 32 },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
  },
  greetingWrap: { flex: 1 },
  greeting: { fontSize: 20, fontWeight: '800', color: colors.ink, letterSpacing: -0.3 },
  brandSub: { marginTop: 2, fontSize: 11.5, fontWeight: '600', color: colors.steel },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  dateText: { fontSize: 13, fontWeight: '700', color: colors.steel },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 10,
    backgroundColor: colors.gold,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  primaryCtaText: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: colors.ink,
  },
  healthCard: { padding: 16, marginBottom: 12 },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.steel,
  },
  healthValueRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  healthValue: {
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -1,
    color: colors.ink,
    lineHeight: 38,
  },
  healthUnit: { fontSize: 13, fontWeight: '700', color: colors.ink },
  healthSub: { marginTop: 4, fontSize: 12, color: colors.steel, lineHeight: 17 },
  chipRow: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  metricChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  metricDot: { width: 6, height: 6, borderRadius: 3 },
  metricChipText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  alertsCard: { padding: 16, marginBottom: 12 },
  alertList: { marginTop: 8 },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: 'rgba(10,31,52,0.07)',
  },
  alertIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertBody: { flex: 1 },
  alertTitle: { fontSize: 13, fontWeight: '800', color: colors.ink },
  alertDetail: { marginTop: 2, fontSize: 11, color: colors.steel },
  caughtUpRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(10,31,52,0.07)',
  },
  websiteCard: { padding: 16, marginBottom: 14 },
  cardHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  websiteStats: { marginTop: 12, flexDirection: 'row' },
  websiteStat: { flex: 1 },
  websiteValue: { fontSize: 22, fontWeight: '900', color: colors.ink, letterSpacing: -0.5 },
  websiteLabel: {
    marginTop: 3,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: colors.steel,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.steel,
  },
  sectionLink: { fontSize: 11, fontWeight: '800', color: colors.blue },
})
