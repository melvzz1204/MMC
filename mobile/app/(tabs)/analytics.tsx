import { useCallback, useMemo, useState } from 'react'
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useQuery } from '@tanstack/react-query'
import { apiFetch, ApiError } from '@/api/client'
import type { WebsiteAnalytics } from '@/api/types'
import { useAuth } from '@/auth/AuthContext'
import { ScreenHeader } from '@/components/ScreenHeader'
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
} from '@/components/ui'
import { formatNumber } from '@/lib/format'
import { colors } from '@/theme/colors'

type RangeKey = '7d' | '30d'
type IconName = keyof typeof Ionicons.glyphMap

function shortDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

function rate(part: number, total: number, digits = 0): string {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return '—'
  const value = (part / total) * 100
  return `${value.toFixed(digits)}%`
}

export default function AnalyticsScreen() {
  const { canViewWebsiteAnalytics } = useAuth()
  const [range, setRange] = useState<RangeKey>('7d')
  const [refreshing, setRefreshing] = useState(false)

  const query = useQuery({
    queryKey: ['mobile-analytics', range],
    queryFn: () => apiFetch<WebsiteAnalytics>(`/analytics/website?range=${range}`),
    enabled: canViewWebsiteAnalytics,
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
  const trendPoints = data?.trend.points ?? []
  const sourceTotal = useMemo(
    () => (data?.sources ?? []).reduce((sum, source) => sum + source.count, 0),
    [data?.sources],
  )
  const ctaTotal = useMemo(
    () => (data?.topCtas ?? []).reduce((sum, cta) => sum + cta.count, 0),
    [data?.topCtas],
  )

  if (!canViewWebsiteAnalytics) {
    return (
      <Screen>
        <ScreenHeader title="Website Stats" showBell={false} />
        <View style={styles.padded}>
          <EmptyState
            title="Website stats unavailable"
            description="Staff accounts cannot view website stats."
          />
        </View>
      </Screen>
    )
  }

  return (
    <Screen>
      <ScreenHeader title="Website Stats" subtitle="Website visits and form activity" />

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
        <View style={styles.rangeRow}>
          <View style={styles.rangeControl}>
            {(['7d', '30d'] as RangeKey[]).map((item) => {
              const active = range === item
              return (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  onPress={() => setRange(item)}
                  style={[styles.rangeOption, active && styles.rangeOptionActive]}
                >
                  <Text style={[styles.rangeText, active && styles.rangeTextActive]}>
                    {item === '7d' ? '7 Days' : '30 Days'}
                  </Text>
                </Pressable>
              )
            })}
          </View>
          {data ? (
            <Text style={styles.rangePeriod}>
              {shortDate(data.meta.from)} - {shortDate(data.meta.to)}
            </Text>
          ) : null}
        </View>

        {query.isLoading ? (
          <LoadingState label="Loading website stats..." />
        ) : query.isError ? (
          <ErrorState
            message={
              query.error instanceof ApiError
                ? query.error.message
                : 'Could not load website stats.'
            }
            onRetry={() => void query.refetch()}
          />
        ) : data ? (
          <>
            <View style={styles.kpiGrid}>
              <KpiTile
                icon="people-outline"
                label="Visitors"
                value={formatNumber(data.uniqueVisitors)}
                tone="blue"
              />
              <KpiTile
                icon="eye-outline"
                label="Page Views"
                value={formatNumber(data.pageViews)}
                tone="navy"
              />
              <KpiTile
                icon="document-text-outline"
                label="Quote Forms"
                value={formatNumber(data.quoteSubmits)}
                tone="green"
              />
              <KpiTile
                icon="flash-outline"
                label="Button Clicks"
                value={formatNumber(data.ctaClicks)}
                tone="gold"
              />
            </View>

            <Card style={styles.chartCard}>
              <View style={styles.cardHeadRow}>
                <View>
                  <Text style={styles.eyebrow}>Page views over time</Text>
                  <Text style={styles.cardSubtitle}>
                    {formatNumber(data.pageViews)} views across {data.meta.days} days
                  </Text>
                </View>
                <View style={styles.cardIcon}>
                  <Ionicons name="bar-chart-outline" size={17} color={colors.blue} />
                </View>
              </View>
              {trendPoints.length === 0 ? (
                <Text style={styles.mutedText}>No page views yet.</Text>
              ) : (
                <TrendChart points={trendPoints} dense={trendPoints.length > 10} />
              )}
            </Card>

            <Card style={styles.listCard}>
              <Text style={styles.eyebrow}>Where visitors came from</Text>
              {data.sources.length === 0 ? (
                <Text style={styles.mutedText}>No visitor sources yet.</Text>
              ) : (
                data.sources.slice(0, 5).map((source) => (
                  <BreakdownRow
                    key={source.source}
                    label={source.source}
                    meta={`${rate(source.count, sourceTotal)} (${formatNumber(source.count)})`}
                    percent={sourceTotal > 0 ? (source.count / sourceTotal) * 100 : 0}
                  />
                ))
              )}
            </Card>

            <Card style={styles.listCard}>
              <Text style={styles.eyebrow}>Most clicked buttons</Text>
              {data.topCtas.length === 0 ? (
                <Text style={styles.mutedText}>No button clicks yet.</Text>
              ) : (
                data.topCtas.slice(0, 5).map((cta) => (
                  <BreakdownRow
                    key={cta.label}
                    label={cta.label}
                    meta={`${formatNumber(cta.count)} clicks (${rate(cta.count, ctaTotal)})`}
                    percent={ctaTotal > 0 ? (cta.count / ctaTotal) * 100 : 0}
                    tone="gold"
                  />
                ))
              )}
            </Card>

            <Card style={styles.funnelCard}>
              <Text style={styles.eyebrow}>From visit to quote form</Text>
              <View style={styles.funnelRow}>
                <FunnelStep
                  value={formatNumber(data.uniqueVisitors)}
                  label="Visitors"
                />
                <FunnelArrow />
                <FunnelStep
                  value={formatNumber(data.ctaClicks)}
                  label="Button Clicks"
                  meta={rate(data.ctaClicks, data.uniqueVisitors, 1)}
                />
                <FunnelArrow />
                <FunnelStep
                  value={formatNumber(data.quoteSubmits)}
                  label="Quote Forms"
                  meta={rate(data.quoteSubmits, data.uniqueVisitors, 1)}
                />
              </View>
              <Text style={styles.funnelNote}>
                Percentages are based on total visitors.
              </Text>
            </Card>

            <Card style={styles.listCard}>
              <Text style={styles.eyebrow}>Most viewed pages</Text>
              {data.topPages.length === 0 ? (
                <Text style={styles.mutedText}>No page views yet.</Text>
              ) : (
                data.topPages.slice(0, 5).map((page) => (
                  <BreakdownRow
                    key={page.path}
                    label={page.path}
                    meta={`${formatNumber(page.count)} views (${rate(page.count, data.pageViews)})`}
                    percent={data.pageViews > 0 ? (page.count / data.pageViews) * 100 : 0}
                    tone="navy"
                  />
                ))
              )}
            </Card>

            <Text style={styles.footnote}>We only count anonymous website visits and clicks.</Text>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  )
}

function KpiTile({
  icon,
  label,
  value,
  tone,
}: {
  icon: IconName
  label: string
  value: string
  tone: 'blue' | 'navy' | 'green' | 'gold'
}) {
  const palette = {
    blue: { bg: colors.blueSoft, color: colors.blue },
    navy: { bg: 'rgba(10,31,52,0.07)', color: colors.ink },
    green: { bg: colors.successBg, color: colors.success },
    gold: { bg: 'rgba(244,183,64,0.22)', color: colors.warning },
  }[tone]
  return (
    <View style={styles.kpiTile}>
      <View style={styles.kpiTopRow}>
        <Text style={styles.kpiLabel} numberOfLines={1}>
          {label}
        </Text>
        <View style={[styles.kpiIcon, { backgroundColor: palette.bg }]}>
          <Ionicons name={icon} size={14} color={palette.color} />
        </View>
      </View>
      <Text style={styles.kpiValue}>{value}</Text>
    </View>
  )
}

function TrendChart({
  points,
  dense,
}: {
  points: WebsiteAnalytics['trend']['points']
  dense: boolean
}) {
  const maxViews = Math.max(1, ...points.map((point) => point.views))
  const chart = (
    <View style={[styles.chartRow, dense && styles.chartRowDense]}>
      {points.map((point, index) => {
        const height = Math.max(5, Math.round((point.views / maxViews) * 98))
        const showDate = !dense || index % 5 === 0 || index === points.length - 1
        return (
          <View key={point.bucketStart} style={[styles.barColumn, dense && styles.barColumnDense]}>
            <Text style={styles.barValue}>{point.views > 0 ? point.views : ''}</Text>
            <View
              style={[
                styles.bar,
                { height },
                point.views === 0 && styles.barZero,
                index === points.length - 1 && points.length > 1 && styles.barLatest,
              ]}
            />
            <Text style={styles.barLabel} numberOfLines={1}>
              {showDate ? shortDate(point.bucketStart) : ''}
            </Text>
          </View>
        )
      })}
    </View>
  )
  if (!dense) return chart
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chartScroll}>
      {chart}
    </ScrollView>
  )
}

function BreakdownRow({
  label,
  meta,
  percent,
  tone = 'blue',
}: {
  label: string
  meta: string
  percent: number
  tone?: 'blue' | 'gold' | 'navy'
}) {
  const fill = {
    blue: colors.blue,
    gold: colors.gold,
    navy: colors.ink,
  }[tone]
  return (
    <View style={styles.breakdownRow}>
      <View style={styles.breakdownHead}>
        <Text style={styles.breakdownLabel} numberOfLines={1}>
          {label}
        </Text>
        <Text style={styles.breakdownMeta} numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            { width: `${Math.max(3, Math.min(100, percent))}%`, backgroundColor: fill },
          ]}
        />
      </View>
    </View>
  )
}

function FunnelStep({
  value,
  label,
  meta,
}: {
  value: string
  label: string
  meta?: string
}) {
  return (
    <View style={styles.funnelStep}>
      <Text style={styles.funnelValue}>{value}</Text>
      <Text style={styles.funnelLabel} numberOfLines={1}>
        {label}
      </Text>
      {meta ? <Text style={styles.funnelMeta}>{meta}</Text> : null}
    </View>
  )
}

function FunnelArrow() {
  return <Ionicons name="chevron-forward" size={14} color={colors.steel} />
}

const styles = StyleSheet.create({
  padded: { paddingHorizontal: 16 },
  content: { paddingHorizontal: 16, paddingBottom: 32 },
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  rangeControl: {
    flexDirection: 'row',
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 3,
  },
  rangeOption: {
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  rangeOptionActive: { backgroundColor: colors.ink },
  rangeText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: colors.steel,
  },
  rangeTextActive: { color: colors.white },
  rangePeriod: { fontSize: 11, fontWeight: '700', color: colors.steel },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  kpiTile: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: colors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  kpiTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  kpiLabel: {
    flex: 1,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: colors.steel,
  },
  kpiIcon: {
    width: 25,
    height: 25,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiValue: {
    marginTop: 7,
    fontSize: 23,
    fontWeight: '900',
    letterSpacing: -0.6,
    color: colors.ink,
  },
  cardHeadRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: colors.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.steel,
  },
  cardSubtitle: { marginTop: 4, fontSize: 12, color: colors.steel },
  chartCard: { padding: 16, paddingBottom: 12, marginBottom: 12 },
  chartRow: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 4,
    minHeight: 136,
  },
  chartRowDense: { justifyContent: 'flex-start', gap: 0 },
  chartScroll: { paddingRight: 4 },
  barColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    minWidth: 30,
  },
  barColumnDense: { flex: 0, width: 30 },
  barValue: { fontSize: 9, fontWeight: '700', color: colors.steel, marginBottom: 3 },
  bar: {
    width: 20,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    backgroundColor: colors.blue,
  },
  barZero: { backgroundColor: colors.mist },
  barLatest: { backgroundColor: colors.ink },
  barLabel: { marginTop: 6, fontSize: 9, color: colors.steel, textAlign: 'center' },
  listCard: { padding: 16, marginBottom: 12 },
  mutedText: { fontSize: 13, color: colors.steel, paddingTop: 10, paddingBottom: 2 },
  breakdownRow: { marginTop: 13 },
  breakdownHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  breakdownLabel: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.ink },
  breakdownMeta: { fontSize: 11, fontWeight: '700', color: colors.steel },
  track: {
    marginTop: 6,
    height: 6,
    borderRadius: 999,
    backgroundColor: colors.mist,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: 999 },
  funnelCard: { padding: 16, marginBottom: 12 },
  funnelRow: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  funnelStep: { flex: 1, alignItems: 'center' },
  funnelValue: { fontSize: 21, fontWeight: '900', color: colors.ink, letterSpacing: -0.5 },
  funnelLabel: {
    marginTop: 3,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    color: colors.steel,
    textAlign: 'center',
  },
  funnelMeta: { marginTop: 4, fontSize: 11, fontWeight: '800', color: colors.blue },
  funnelNote: { marginTop: 13, fontSize: 10.5, color: colors.steel, textAlign: 'center' },
  footnote: {
    marginTop: 2,
    fontSize: 11,
    color: colors.steel,
    textAlign: 'center',
  },
})
