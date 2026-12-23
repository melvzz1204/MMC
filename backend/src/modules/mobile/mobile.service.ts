import { OPEN_LEAD_STATUSES } from '@mmc/shared'
import { Lead, User } from '../../db/models'
import type { AuthContext } from '../../types/auth'
import { AppError } from '../../utils/AppError'
import { leadScopeFilter, mergeFilters, requirePermission } from '../../utils/access'
import { addDays, parseStringQuery, startOfManilaDay } from '../../utils/dates'
import { serializeLead } from '../leads/lead.service'
import { getWebsiteMetrics } from '../reports/report.service'
import { countUnreadNotifications } from '../../services/notification.service'

function manilaDateString(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return `${read('year')}-${read('month')}-${read('day')}`
}

function safeManilaDay(value: string): Date | null {
  if (!value) return null
  try {
    const parsed = startOfManilaDay(value)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  } catch {
    return null
  }
}

export function resolveMobileRange(query: Record<string, unknown>, defaultDays = 7) {
  const now = new Date()
  const today = startOfManilaDay(manilaDateString(now))
  const rangeRaw = parseStringQuery(query.range, 10)
  const requestedDays = rangeRaw === '30d' ? 30 : rangeRaw === '7d' ? 7 : defaultDays
  const fromRaw = safeManilaDay(parseStringQuery(query.from, 40))
  const toStart = safeManilaDay(parseStringQuery(query.to, 40))

  let toExclusive = toStart ? addDays(toStart, 1) : addDays(today, 1)
  let from = fromRaw ?? addDays(today, -(requestedDays - 1))
  if (from >= toExclusive) {
    from = addDays(today, -(requestedDays - 1))
    toExclusive = addDays(today, 1)
  }
  const days = Math.max(1, Math.round((toExclusive.getTime() - from.getTime()) / 86_400_000))
  return { from, toExclusive, range: `${days}d`, days }
}

export async function getMobileHome(auth: AuthContext, query: Record<string, unknown>) {
  const { from, toExclusive, range } = resolveMobileRange(query, 7)
  const now = new Date()
  const scopeLead = leadScopeFilter(auth)
  const openMatch = mergeFilters(scopeLead, { status: { $in: OPEN_LEAD_STATUSES } })
  const createdMatch = mergeFilters(scopeLead, { createdAt: { $gte: from, $lt: toExclusive } })
  const uncontactedMatch = mergeFilters(openMatch, { firstContactedAt: null })
  const overdueFollowUpMatch = mergeFilters(openMatch, {
    nextFollowUpAt: { $ne: null, $lt: now },
  })
  const canViewWebsite = auth.user.role !== 'staff'

  const [
    newLeads,
    openLeads,
    uncontactedLeads,
    oldestUncontacted,
    overdueFollowUps,
    latestLeads,
    unreadNotifications,
    websiteMetrics,
  ] = await Promise.all([
    Lead.countDocuments(createdMatch),
    Lead.countDocuments(openMatch),
    Lead.countDocuments(uncontactedMatch),
    Lead.findOne(uncontactedMatch).sort({ createdAt: 1 }).select('createdAt').lean(),
    Lead.countDocuments(overdueFollowUpMatch),
    Lead.find(mergeFilters(scopeLead, {})).sort({ createdAt: -1 }).limit(5).lean(),
    countUnreadNotifications(auth.user.id),
    canViewWebsite ? getWebsiteMetrics(from, toExclusive, 'day') : Promise.resolve(null),
  ])

  const assigneeIds = [
    ...new Set(
      latestLeads
        .map((lead: any) => (lead.assigneeId ? String(lead.assigneeId) : ''))
        .filter(Boolean),
    ),
  ]
  const users = assigneeIds.length
    ? await User.find({ _id: { $in: assigneeIds } }).select('fullName email role').lean()
    : []
  const userMap = new Map(users.map((user: any) => [String(user._id), user]))

  const oldestUncontactedHours = oldestUncontacted?.createdAt
    ? Math.max(
        0,
        Math.round(
          ((now.getTime() - new Date(oldestUncontacted.createdAt).getTime()) / 3_600_000) * 10,
        ) / 10,
      )
    : 0

  return {
    meta: {
      from: from.toISOString(),
      to: toExclusive.toISOString(),
      generatedAt: now.toISOString(),
      range,
      canViewWebsiteAnalytics: canViewWebsite,
    },
    kpis: {
      newLeads,
      openLeads,
      uncontactedLeads,
      oldestUncontactedHours,
      overdueFollowUps,
    },
    website: websiteMetrics
      ? {
          pageViews: websiteMetrics.pageViews,
          uniqueVisitors: websiteMetrics.uniqueVisitors,
          sessions: websiteMetrics.sessions,
          ctaClicks: websiteMetrics.ctaClicks,
          quoteSubmits: websiteMetrics.quoteSubmits,
        }
      : null,
    latestLeads: latestLeads.map((lead: any) => serializeLead(lead, { auth, users: userMap })),
    unreadNotifications,
  }
}

export async function getMobileWebsiteAnalytics(
  auth: AuthContext,
  query: Record<string, unknown>,
) {
  requirePermission(auth, 'reports.view')
  if (auth.user.role === 'staff') {
    throw new AppError('Website analytics are not available for Staff accounts.', {
      status: 403,
      code: 'FORBIDDEN',
    })
  }
  const { from, toExclusive, range, days } = resolveMobileRange(query, 7)
  const metrics = await getWebsiteMetrics(from, toExclusive, 'day')
  return {
    meta: {
      from: from.toISOString(),
      to: toExclusive.toISOString(),
      generatedAt: new Date().toISOString(),
      range,
      days,
      canViewWebsiteAnalytics: true,
    },
    ...metrics,
  }
}
