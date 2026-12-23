import {
  ACTIVE_PROJECT_STAGES,
  LEAD_SOURCE_LABELS,
  LEAD_STATUS_LABELS,
  OPEN_LEAD_STATUSES,
  PROJECT_STAGE_LABELS,
  SERVICE_LABELS,
  type LeadStatus,
  type ProjectStage,
} from '@mmc/shared'
import {
  AnalyticsEvent,
  Client,
  Lead,
  Milestone,
  Project,
  Settings,
  Task,
  User,
} from '../../db/models'
import type { AuthContext } from '../../types/auth'
import {
  canViewFinancials,
  leadScopeFilter,
  mergeFilters,
  projectScopeFilter,
  taskScopeFilter,
} from '../../utils/access'
import { parseStringQuery, startOfManilaDay } from '../../utils/dates'
import { DEFAULT_SETTINGS } from '../../db/seed'

function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function iso(value: Date | string | null | undefined): string | null {
  return value ? new Date(value).toISOString() : null
}

function projectValueStages(match: Record<string, unknown>) {
  return [
    { $match: match },
    {
      $lookup: {
        from: 'projects',
        localField: 'convertedProjectId',
        foreignField: '_id',
        as: 'projectDoc',
      },
    },
    {
      $addFields: {
        effectiveValueCentavos: {
          $ifNull: [{ $arrayElemAt: ['$projectDoc.contractValueCentavos', 0] }, '$estimatedValueCentavos'],
        },
      },
    },
  ]
}

function parseReportRange(query: Record<string, unknown>) {
  const now = new Date()
  const toRaw = parseStringQuery(query.to, 40)
  const fromRaw = parseStringQuery(query.from, 40)
  const toExclusive = toRaw ? new Date(startOfManilaDay(toRaw).getTime() + 24 * 60 * 60 * 1000) : new Date(now.getTime() + 60_000)
  const from = fromRaw ? startOfManilaDay(fromRaw) : new Date(toExclusive.getTime() - 30 * 24 * 60 * 60 * 1000)
  if (Number.isNaN(from.getTime()) || Number.isNaN(toExclusive.getTime()) || from >= toExclusive) {
    return {
      from: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000),
      toExclusive: new Date(now.getTime() + 60_000),
    }
  }
  return { from, toExclusive }
}

export async function getOverviewReport(auth: AuthContext, query: Record<string, unknown>) {
  const { from, toExclusive } = parseReportRange(query)
  const finance = canViewFinancials(auth)
  const now = new Date()
  const scopeLead = leadScopeFilter(auth)
  const scopeProject = await projectScopeFilter(auth)
  const scopeTask = await taskScopeFilter(auth)

  const settings: any =
    (await Settings.findById('company').lean()) ?? { targets: DEFAULT_SETTINGS.targets }
  const targets = { ...DEFAULT_SETTINGS.targets, ...(settings.targets ?? {}) }

  const createdMatch = mergeFilters(scopeLead, { createdAt: { $gte: from, $lt: toExclusive } })
  const openLeadMatch = mergeFilters(scopeLead, { status: { $in: OPEN_LEAD_STATUSES } })
  const activeProjectMatch = mergeFilters(scopeProject, {
    stage: { $in: ACTIVE_PROJECT_STAGES },
    archivedAt: null,
  })
  const staleCutoff = new Date(now.getTime() - targets.staleLeadDays * 24 * 60 * 60 * 1000)
  const projectUpdateCutoff = new Date(
    now.getTime() - targets.projectUpdateStaleDays * 24 * 60 * 60 * 1000,
  )
  const staleLeadMatch = mergeFilters(openLeadMatch, {
    $expr: { $lt: [{ $ifNull: ['$lastActivityAt', '$createdAt'] }, staleCutoff] },
  })
  const overdueFollowUpMatch = mergeFilters(openLeadMatch, {
    nextFollowUpAt: { $ne: null, $lt: now },
  })
  const noFollowUpMatch = mergeFilters(openLeadMatch, { nextFollowUpAt: null })
  const uncontactedMatch = mergeFilters(openLeadMatch, { firstContactedAt: null })
  const overdueTaskMatch = mergeFilters(scopeTask, {
    status: { $in: ['open', 'in_progress'] },
    dueAt: { $ne: null, $lt: now },
  })
  const overdueMilestoneBase = mergeFilters(scopeProject, {
    stage: { $in: ACTIVE_PROJECT_STAGES },
    archivedAt: null,
  })
  const accessibleProjectIds = await Project.distinct('_id', overdueMilestoneBase)
  const overdueMilestoneMatch = {
    projectId: { $in: accessibleProjectIds },
    completedAt: null,
    dueAt: { $ne: null, $lt: now },
  }
  const needsUpdateMatch = mergeFilters(activeProjectMatch, {
    progressUpdatedAt: { $lt: projectUpdateCutoff },
  })

  const days = (toExclusive.getTime() - from.getTime()) / (24 * 60 * 60 * 1000)
  const trendUnit = days > 120 ? 'month' : 'week'

  const [
    newLeadsCount,
    uncontactedCount,
    oldestUncontacted,
    overdueFollowUps,
    noFollowUpCount,
    staleLeadCount,
    openLeadCount,
    overdueTasks,
    overdueMilestones,
    activeProjects,
    projectsNeedingUpdate,
    missingValueLeads,
    activeProjectsMissingValue,
    missingTargetDateProjects,
    responseRows,
    pipelineRows,
    outcomeRows,
    trendRows,
    serviceRows,
    sourceRows,
    locationRows,
    lossReasonRows,
  ] = await Promise.all([
    Lead.countDocuments(createdMatch),
    Lead.countDocuments(uncontactedMatch),
    Lead.findOne(uncontactedMatch).sort({ createdAt: 1 }).select('createdAt').lean(),
    Lead.countDocuments(overdueFollowUpMatch),
    Lead.countDocuments(noFollowUpMatch),
    Lead.countDocuments(staleLeadMatch),
    Lead.countDocuments(openLeadMatch),
    Task.countDocuments(overdueTaskMatch),
    Milestone.countDocuments(overdueMilestoneMatch),
    Project.countDocuments(activeProjectMatch),
    Project.countDocuments(needsUpdateMatch),
    Lead.countDocuments(mergeFilters(createdMatch, { estimatedValueCentavos: null })),
    Project.countDocuments(mergeFilters(activeProjectMatch, { contractValueCentavos: null })),
    Project.countDocuments(mergeFilters(activeProjectMatch, { targetEndDate: null })),
    Lead.aggregate([
      {
        $match: mergeFilters(createdMatch, {
          firstContactedAt: { $ne: null },
        }),
      },
      {
        $project: {
          minutes: {
            $divide: [{ $subtract: ['$firstContactedAt', '$createdAt'] }, 60000],
          },
        },
      },
      { $sort: { minutes: 1 } },
    ]),
    Lead.aggregate([
      { $match: openLeadMatch },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          withValue: {
            $sum: { $cond: [{ $ne: ['$estimatedValueCentavos', null] }, 1, 0] },
          },
          valueCentavos: { $sum: { $ifNull: ['$estimatedValueCentavos', 0] } },
        },
      },
    ]),
    Lead.aggregate([
      ...projectValueStages(
        mergeFilters(scopeLead, {
          $or: [
            { wonAt: { $gte: from, $lt: toExclusive } },
            { lostAt: { $gte: from, $lt: toExclusive } },
          ],
        }),
      ),
      {
        $addFields: {
          outcome: {
            $cond: [
              {
                $and: [
                  { $ne: ['$wonAt', null] },
                  { $gte: ['$wonAt', from] },
                  { $lt: ['$wonAt', toExclusive] },
                ],
              },
              'won',
              'lost',
            ],
          },
        },
      },
      {
        $group: {
          _id: '$outcome',
          count: { $sum: 1 },
          withValue: {
            $sum: { $cond: [{ $ne: ['$effectiveValueCentavos', null] }, 1, 0] },
          },
          valueCentavos: { $sum: { $ifNull: ['$effectiveValueCentavos', 0] } },
        },
      },
    ]),
    Lead.aggregate([
      { $match: createdMatch },
      {
        $group: {
          _id: {
            $dateTrunc: {
              date: '$createdAt',
              unit: trendUnit,
              timezone: 'Asia/Manila',
              startOfWeek: 'monday',
            },
          },
          newLeads: { $sum: 1 },
          contacted: {
            $sum: { $cond: [{ $ne: ['$firstContactedAt', null] }, 1, 0] },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Lead.aggregate([
      ...projectValueStages(createdMatch),
      {
        $group: {
          _id: '$serviceId',
          total: { $sum: 1 },
          progressed: {
            $sum: {
              $cond: [
                { $in: ['$status', ['qualified', 'site_visit', 'proposal_sent', 'won']] },
                1,
                0,
              ],
            },
          },
          wonCount: { $sum: { $cond: [{ $eq: ['$status', 'won'] }, 1, 0] } },
          wonValueCentavos: {
            $sum: {
              $cond: [
                { $eq: ['$status', 'won'] },
                { $ifNull: ['$effectiveValueCentavos', 0] },
                0,
              ],
            },
          },
        },
      },
      { $sort: { total: -1 } },
    ]),
    Lead.aggregate([
      ...projectValueStages(createdMatch),
      {
        $group: {
          _id: '$source',
          count: { $sum: 1 },
          wonCount: { $sum: { $cond: [{ $eq: ['$status', 'won'] }, 1, 0] } },
          wonValueCentavos: {
            $sum: {
              $cond: [
                { $eq: ['$status', 'won'] },
                { $ifNull: ['$effectiveValueCentavos', 0] },
                0,
              ],
            },
          },
        },
      },
      { $sort: { count: -1 } },
    ]),
    Lead.aggregate([
      { $match: createdMatch },
      { $group: { _id: '$location', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 6 },
    ]),
    Lead.aggregate([
      {
        $match: mergeFilters(scopeLead, { lostAt: { $gte: from, $lt: toExclusive } }),
      },
      {
        $group: {
          _id: { $ifNull: [{ $cond: [{ $eq: ['$lostReasonLabel', ''] }, null, '$lostReasonLabel'] }, 'Not specified'] },
          count: { $sum: 1 },
          valueCentavos: { $sum: { $ifNull: ['$estimatedValueCentavos', 0] } },
        },
      },
      { $sort: { count: -1 } },
    ]),
  ])

  const responseMinutes = responseRows.map((row: any) => Math.max(0, row.minutes))
  const firstResponseMinutesMedian = median(responseMinutes)
  const withinTarget = responseMinutes.filter(
    (minutes: number) => minutes <= targets.firstResponseMinutes,
  ).length

  const pipelineMap = new Map(pipelineRows.map((row: any) => [row._id, row]))
  const pipeline = OPEN_LEAD_STATUSES.map((status) => {
    const row: any = pipelineMap.get(status) ?? { count: 0, valueCentavos: 0, withValue: 0 }
    return {
      status,
      label: LEAD_STATUS_LABELS[status],
      count: row.count ?? 0,
      valueCentavos: finance ? (row.valueCentavos ?? 0) : null,
      withValue: row.withValue ?? 0,
    }
  })
  const pipelineCount = pipeline.reduce((sum, row) => sum + row.count, 0)
  const pipelineWithValue = pipeline.reduce((sum, row) => sum + row.withValue, 0)
  const pipelineValueCentavos = pipeline.reduce((sum, row) => sum + (row.valueCentavos ?? 0), 0)

  const wonRow: any = outcomeRows.find((row: any) => row._id === 'won') ?? {
    count: 0,
    valueCentavos: 0,
    withValue: 0,
  }
  const lostRow: any = outcomeRows.find((row: any) => row._id === 'lost') ?? {
    count: 0,
    valueCentavos: 0,
    withValue: 0,
  }
  const decidedCount = wonRow.count + lostRow.count

  const serviceDemand = serviceRows.map((row: any) => ({
    serviceId: row._id,
    serviceLabel: SERVICE_LABELS[row._id] ?? row._id,
    total: row.total,
    progressed: row.progressed,
    wonCount: row.wonCount,
    wonValueCentavos: finance ? row.wonValueCentavos : null,
  }))

  const sources = sourceRows.map((row: any) => ({
    source: row._id ?? 'website',
    label: LEAD_SOURCE_LABELS[row._id] ?? row._id ?? 'Website form',
    count: row.count,
    wonCount: row.wonCount,
    wonValueCentavos: finance ? row.wonValueCentavos : null,
  }))

  const lossReasons = lossReasonRows.map((row: any) => ({
    label: row._id,
    count: row.count,
    valueCentavos: finance ? row.valueCentavos : null,
  }))

  const projectHealth = await buildProjectHealth(auth, activeProjectMatch, projectUpdateCutoff)
  const projectsAtRisk = projectHealth.filter((project) => project.isAtRisk).length
  const website =
    auth.user.role === 'staff' ? null : await getWebsiteMetrics(from, toExclusive, trendUnit)

  const oldestUncontactedHours = oldestUncontacted?.createdAt
    ? Math.max(0, round((now.getTime() - new Date(oldestUncontacted.createdAt).getTime()) / 3_600_000))
    : 0
  const firstResponseOverdue = await Lead.countDocuments(
    mergeFilters(uncontactedMatch, {
      createdAt: { $lt: new Date(now.getTime() - targets.firstResponseMinutes * 60_000) },
    }),
  )

  const dataQuality = {
    leadsMissingEstimatedValue: missingValueLeads,
    leadsInPeriod: newLeadsCount,
    activeProjectsMissingContractValue: activeProjectsMissingValue,
    activeProjectsMissingTargetDate: missingTargetDateProjects,
    openLeadsWithoutFollowUp: noFollowUpCount,
  }

  const insights: Array<{
    id: string
    severity: 'warning' | 'info'
    title: string
    detail: string
    count: number
    href: string
  }> = []

  if (uncontactedCount > 0) {
    insights.push({
      id: 'uncontacted-leads',
      severity: 'warning',
      title: `${uncontactedCount} lead${uncontactedCount === 1 ? '' : 's'} not yet contacted`,
      detail:
        oldestUncontactedHours > 0
          ? `The oldest uncontacted lead is about ${Math.round(oldestUncontactedHours)} hour${Math.round(oldestUncontactedHours) === 1 ? '' : 's'} old. Assign or contact it next.`
          : 'Review new leads and log the first contact.',
      count: uncontactedCount,
      href: '/leads?uncontacted=1',
    })
  }
  if (overdueFollowUps > 0) {
    insights.push({
      id: 'overdue-followups',
      severity: 'warning',
      title: `${overdueFollowUps} follow-up${overdueFollowUps === 1 ? '' : 's'} overdue`,
      detail: 'These open leads have a follow-up date in the past. Log the next step or reschedule.',
      count: overdueFollowUps,
      href: '/leads?followUp=overdue',
    })
  }
  if (overdueTasks > 0) {
    insights.push({
      id: 'overdue-tasks',
      severity: 'warning',
      title: `${overdueTasks} task${overdueTasks === 1 ? '' : 's'} overdue`,
      detail: 'Review due dates and finish or reassign the oldest work.',
      count: overdueTasks,
      href: '/tasks?overdue=1',
    })
  }
  if (projectsNeedingUpdate > 0) {
    insights.push({
      id: 'projects-needing-update',
      severity: 'warning',
      title: `${projectsNeedingUpdate} active project${projectsNeedingUpdate === 1 ? '' : 's'} need a progress update`,
      detail: `No update has been logged in the last ${targets.projectUpdateStaleDays} days. Add a site update or adjust the target.`,
      count: projectsNeedingUpdate,
      href: '/projects?active=1',
    })
  }
  if (overdueMilestones > 0) {
    insights.push({
      id: 'overdue-milestones',
      severity: 'warning',
      title: `${overdueMilestones} milestone${overdueMilestones === 1 ? '' : 's'} overdue`,
      detail: 'Open at-risk projects to review overdue milestones and completion dates.',
      count: overdueMilestones,
      href: '/projects?active=1',
    })
  }
  if (noFollowUpCount > 0) {
    insights.push({
      id: 'no-follow-up',
      severity: 'info',
      title: `${noFollowUpCount} open lead${noFollowUpCount === 1 ? '' : 's'} without a next follow-up`,
      detail: 'Set a follow-up date so open opportunities do not go cold.',
      count: noFollowUpCount,
      href: '/leads?followUp=none',
    })
  }
  if (staleLeadCount > 0) {
    insights.push({
      id: 'stale-leads',
      severity: 'info',
      title: `${staleLeadCount} open lead${staleLeadCount === 1 ? '' : 's'} untouched for ${targets.staleLeadDays}+ days`,
      detail: 'Contact, requalify, mark Lost with a reason, or archive these leads.',
      count: staleLeadCount,
      href: '/leads?open=1',
    })
  }
  if (lossReasons.length > 0 && lossReasons[0].count > 0) {
    insights.push({
      id: 'top-loss-reason',
      severity: 'info',
      title: `Top loss reason: ${lossReasons[0].label}`,
      detail: `${lossReasons[0].count} lost lead${lossReasons[0].count === 1 ? '' : 's'} in this period. Review qualification or estimate assumptions if this repeats.`,
      count: lossReasons[0].count,
      href: '/leads?status=lost',
    })
  }
  if (serviceDemand.length > 0 && serviceDemand[0].total > 0) {
    insights.push({
      id: 'top-service-demand',
      severity: 'info',
      title: `Most requested: ${serviceDemand[0].serviceLabel}`,
      detail: `${serviceDemand[0].total} inquir${serviceDemand[0].total === 1 ? 'y' : 'ies'} in this period, ${serviceDemand[0].wonCount} won so far.`,
      count: serviceDemand[0].total,
      href: `/leads?serviceId=${encodeURIComponent(serviceDemand[0].serviceId)}`,
    })
  }
  if (finance && missingValueLeads > 0) {
    insights.push({
      id: 'missing-values',
      severity: 'info',
      title: `${missingValueLeads} lead${missingValueLeads === 1 ? '' : 's'} missing an estimated value`,
      detail: 'Pipeline value and value coverage are understated until estimates are added.',
      count: missingValueLeads,
      href: '/leads',
    })
  }
  if (insights.length === 0) {
    insights.push({
      id: 'all-clear',
      severity: 'info',
      title: 'No urgent work queue items',
      detail: 'Uncontacted leads, follow-ups, overdue tasks, and project updates are clear for now.',
      count: 0,
      href: '/leads',
    })
  }

  return {
    meta: {
      from: from.toISOString(),
      to: toExclusive.toISOString(),
      generatedAt: now.toISOString(),
      canViewFinancials: finance,
      trendUnit,
      targets,
    },
    kpis: {
      newLeads: newLeadsCount,
      openLeads: openLeadCount,
      uncontactedLeads: uncontactedCount,
      oldestUncontactedHours,
      overdueFollowUps,
      firstResponseMinutesMedian:
        firstResponseMinutesMedian === null ? null : round(firstResponseMinutesMedian),
      firstResponseWithinTarget: withinTarget,
      firstResponseContactedCount: responseMinutes.length,
      firstResponseTargetMinutes: targets.firstResponseMinutes,
      firstResponseOverdue,
      pipelineCount,
      pipelineValueCentavos: finance ? pipelineValueCentavos : null,
      pipelineValueCoverage:
        pipelineCount > 0 ? round((pipelineWithValue / pipelineCount) * 100, 0) : 0,
      wonCount: wonRow.count,
      lostCount: lostRow.count,
      winRate: decidedCount > 0 ? round((wonRow.count / decidedCount) * 100, 0) : null,
      wonValueCentavos: finance ? wonRow.valueCentavos : null,
      activeProjects,
      projectsAtRisk,
      overdueTasks,
      overdueMilestones,
      projectsNeedingUpdate,
    },
    pipeline,
    trend: {
      unit: trendUnit,
      points: trendRows.map((row: any) => ({
        bucketStart: iso(row._id),
        newLeads: row.newLeads,
        contacted: row.contacted,
      })),
    },
    serviceDemand,
    sources,
    locations: locationRows.map((row: any) => ({ location: row._id || 'Not specified', count: row.count })),
    lossReasons,
    projectHealth,
    website,
    workQueue: {
      uncontactedLeads: uncontactedCount,
      overdueFollowUps,
      openLeadsWithoutFollowUp: noFollowUpCount,
      staleLeads: staleLeadCount,
      overdueTasks,
      overdueMilestones,
      projectsNeedingUpdate,
    },
    dataQuality,
    insights,
  }
}

export async function getWebsiteMetrics(from: Date, toExclusive: Date, trendUnit: string) {
  const range = { createdAt: { $gte: from, $lt: toExclusive } }
  const pageViewMatch = { ...range, name: 'page_view' }

  const [pageViews, uniqueVisitors, sessions, ctaClicks, quoteSubmits, topCtaRows, topPageRows, sourceRows, trendRows] =
    await Promise.all([
      AnalyticsEvent.countDocuments(pageViewMatch),
      AnalyticsEvent.distinct('visitorId', pageViewMatch),
      AnalyticsEvent.distinct('sessionId', pageViewMatch),
      AnalyticsEvent.countDocuments({ ...range, name: 'cta_click' }),
      AnalyticsEvent.countDocuments({ ...range, name: 'quote_submit' }),
      AnalyticsEvent.aggregate([
        { $match: { ...range, name: 'cta_click' } },
        {
          $group: {
            _id: { $cond: [{ $eq: ['$label', ''] }, 'Unlabelled', '$label'] },
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
        { $limit: 8 },
      ]),
      AnalyticsEvent.aggregate([
        { $match: pageViewMatch },
        { $group: { _id: '$path', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 8 },
      ]),
      AnalyticsEvent.aggregate([
        { $match: pageViewMatch },
        {
          $addFields: {
            source: {
              $cond: [
                { $ne: ['$utmSource', ''] },
                '$utmSource',
                { $cond: [{ $ne: ['$referrerHost', ''] }, '$referrerHost', 'direct'] },
              ],
            },
          },
        },
        { $group: { _id: '$source', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 8 },
      ]),
      AnalyticsEvent.aggregate([
        { $match: pageViewMatch },
        {
          $group: {
            _id: {
              $dateTrunc: {
                date: '$createdAt',
                unit: trendUnit,
                timezone: 'Asia/Manila',
                startOfWeek: 'monday',
              },
            },
            views: { $sum: 1 },
            visitors: { $addToSet: '$visitorId' },
          },
        },
        { $project: { views: 1, visitors: { $size: '$visitors' } } },
        { $sort: { _id: 1 } },
      ]),
    ])

  return {
    pageViews,
    uniqueVisitors: uniqueVisitors.length,
    sessions: sessions.length,
    ctaClicks,
    quoteSubmits,
    topCtas: topCtaRows.map((row: any) => ({ label: row._id, count: row.count })),
    topPages: topPageRows.map((row: any) => ({ path: row._id, count: row.count })),
    sources: sourceRows.map((row: any) => ({ source: row._id, count: row.count })),
    trend: {
      unit: trendUnit,
      points: trendRows.map((row: any) => ({
        bucketStart: iso(row._id),
        views: row.views,
        visitors: row.visitors,
      })),
    },
  }
}

async function buildProjectHealth(
  auth: AuthContext,
  activeProjectMatch: Record<string, unknown>,
  projectUpdateCutoff: Date,
) {
  const projects = await Project.find(activeProjectMatch).sort({ progressUpdatedAt: 1 }).limit(60).lean()
  if (projects.length === 0) return []
  const projectIds = projects.map((project: any) => project._id)
  const [clients, managers, milestones, overdueTasks, openTaskCounts] = await Promise.all([
    Client.find({ _id: { $in: projects.map((project: any) => project.clientId) } }).select('name').lean(),
    User.find({
      _id: { $in: projects.map((project: any) => project.managerId).filter(Boolean) },
    })
      .select('fullName')
      .lean(),
    Milestone.find({ projectId: { $in: projectIds }, completedAt: null }).sort({ dueAt: 1 }).lean(),
    Task.aggregate([
      {
        $match: {
          projectId: { $in: projectIds },
          status: { $in: ['open', 'in_progress'] },
          dueAt: { $ne: null, $lt: new Date() },
        },
      },
      { $group: { _id: '$projectId', count: { $sum: 1 } } },
    ]),
    Task.aggregate([
      {
        $match: {
          projectId: { $in: projectIds },
          status: { $in: ['open', 'in_progress'] },
        },
      },
      { $group: { _id: '$projectId', count: { $sum: 1 } } },
    ]),
  ])
  const clientMap = new Map(clients.map((client: any) => [String(client._id), client.name]))
  const managerMap = new Map(managers.map((user: any) => [String(user._id), user.fullName]))
  const overdueMap = new Map(overdueTasks.map((row: any) => [String(row._id), row.count]))
  const openTaskMap = new Map(openTaskCounts.map((row: any) => [String(row._id), row.count]))

  const nextMilestoneMap = new Map<string, any>()
  for (const milestone of milestones) {
    const key = String(milestone.projectId)
    if (!nextMilestoneMap.has(key)) nextMilestoneMap.set(key, milestone)
  }

  const now = new Date()
  const finance = canViewFinancials(auth)

  const health = projects.map((project: any) => {
    const key = String(project._id)
    const nextMilestone = nextMilestoneMap.get(key)
    const overdueTaskCount = overdueMap.get(key) ?? 0
    const overdueMilestone = Boolean(
      nextMilestone?.dueAt && new Date(nextMilestone.dueAt) < now,
    )
    const needsUpdate = new Date(project.progressUpdatedAt) < projectUpdateCutoff
    const daysSinceUpdate = Math.max(
      0,
      Math.floor((now.getTime() - new Date(project.progressUpdatedAt).getTime()) / 86_400_000),
    )
    const reasons: string[] = []
    if (overdueMilestone) reasons.push('Overdue milestone')
    if (overdueTaskCount > 0) reasons.push(`${overdueTaskCount} overdue task${overdueTaskCount === 1 ? '' : 's'}`)
    if (needsUpdate) reasons.push(`No update in ${daysSinceUpdate} day${daysSinceUpdate === 1 ? '' : 's'}`)
    return {
      id: key,
      code: project.code,
      title: project.title,
      clientName: clientMap.get(String(project.clientId)) ?? 'Client',
      stage: project.stage,
      stageLabel: PROJECT_STAGE_LABELS[project.stage as ProjectStage] ?? project.stage,
      managerName: project.managerId ? (managerMap.get(String(project.managerId)) ?? null) : null,
      nextMilestone: nextMilestone
        ? { id: String(nextMilestone._id), title: nextMilestone.title, dueAt: iso(nextMilestone.dueAt) }
        : null,
      openTasks: openTaskMap.get(key) ?? 0,
      overdueTasks: overdueTaskCount,
      progressUpdatedAt: iso(project.progressUpdatedAt),
      daysSinceUpdate,
      needsUpdate,
      isAtRisk: reasons.length > 0,
      riskReasons: reasons,
      contractValueCentavos: finance ? (project.contractValueCentavos ?? null) : null,
    }
  })

  return health.sort((a, b) => Number(b.isAtRisk) - Number(a.isAtRisk) || b.daysSinceUpdate - a.daysSinceUpdate).slice(0, 12)
}

function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  if (/[",\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`
  return text
}

function formatManilaDate(value: Date | string | null | undefined): string {
  if (!value) return ''
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

export async function exportLeadsCsv(auth: AuthContext) {
  const filter = mergeFilters(leadScopeFilter(auth), {})
  const leads = await Lead.find(filter).sort({ createdAt: -1 }).limit(5000).lean()
  const users = await User.find({
    _id: { $in: leads.map((lead: any) => lead.assigneeId).filter(Boolean) },
  })
    .select('fullName')
    .lean()
  const userMap = new Map(users.map((user: any) => [String(user._id), user.fullName]))
  const finance = canViewFinancials(auth)
  const headers = [
    'Reference',
    'Created at (Asia/Manila)',
    'Full name',
    'Email',
    'Phone',
    'Service',
    'Location',
    'Source',
    'Status',
    'Assignee',
    'Next follow-up',
    'First contacted at',
    'Won at',
    'Lost at',
    ...(finance ? ['Estimated value (PHP)', 'Contract value (PHP)'] : []),
    'Message',
  ]
  const projectIds = leads.map((lead: any) => lead.convertedProjectId).filter(Boolean)
  const projects = projectIds.length
    ? await Project.find({ _id: { $in: projectIds } }).select('contractValueCentavos').lean()
    : []
  const contractMap = new Map(projects.map((project: any) => [String(project._id), project.contractValueCentavos]))

  const rows = leads.map((lead: any) => [
    lead.publicId,
    formatManilaDate(lead.createdAt),
    lead.fullName,
    lead.email,
    lead.phone,
    SERVICE_LABELS[lead.serviceId] ?? lead.serviceId,
    lead.location,
    LEAD_SOURCE_LABELS[lead.source] ?? lead.source,
    LEAD_STATUS_LABELS[lead.status as LeadStatus] ?? lead.status,
    lead.assigneeId ? (userMap.get(String(lead.assigneeId)) ?? '') : '',
    formatManilaDate(lead.nextFollowUpAt),
    formatManilaDate(lead.firstContactedAt),
    formatManilaDate(lead.wonAt),
    formatManilaDate(lead.lostAt),
    ...(finance
      ? [
          lead.estimatedValueCentavos != null ? (lead.estimatedValueCentavos / 100).toFixed(2) : '',
          lead.convertedProjectId && contractMap.get(String(lead.convertedProjectId)) != null
            ? (contractMap.get(String(lead.convertedProjectId)) / 100).toFixed(2)
            : '',
        ]
      : []),
    lead.message,
  ])
  return toCsv(headers, rows)
}

export async function exportProjectsCsv(auth: AuthContext) {
  const scope = await projectScopeFilter(auth)
  const projects = await Project.find(mergeFilters(scope, {})).sort({ createdAt: -1 }).limit(5000).lean()
  const [clients, managers] = await Promise.all([
    Client.find({ _id: { $in: projects.map((project: any) => project.clientId) } }).select('name').lean(),
    User.find({ _id: { $in: projects.map((project: any) => project.managerId).filter(Boolean) } })
      .select('fullName')
      .lean(),
  ])
  const clientMap = new Map(clients.map((client: any) => [String(client._id), client.name]))
  const managerMap = new Map(managers.map((user: any) => [String(user._id), user.fullName]))
  const finance = canViewFinancials(auth)
  const headers = [
    'Project code',
    'Title',
    'Client',
    'Stage',
    'Services',
    'Location',
    'Manager',
    ...(finance ? ['Estimated value (PHP)', 'Contract value (PHP)'] : []),
    'Target start',
    'Target end',
    'Actual start',
    'Actual end',
    'Last progress update (Asia/Manila)',
    'Created at (Asia/Manila)',
  ]
  const rows = projects.map((project: any) => [
    project.code,
    project.title,
    clientMap.get(String(project.clientId)) ?? '',
    PROJECT_STAGE_LABELS[project.stage as ProjectStage] ?? project.stage,
    (project.serviceIds ?? []).map((id: string) => SERVICE_LABELS[id] ?? id).join('; '),
    project.location ?? '',
    project.managerId ? (managerMap.get(String(project.managerId)) ?? '') : '',
    ...(finance
      ? [
          project.estimatedValueCentavos != null ? (project.estimatedValueCentavos / 100).toFixed(2) : '',
          project.contractValueCentavos != null ? (project.contractValueCentavos / 100).toFixed(2) : '',
        ]
      : []),
    formatManilaDate(project.targetStartDate),
    formatManilaDate(project.targetEndDate),
    formatManilaDate(project.actualStartDate),
    formatManilaDate(project.actualEndDate),
    formatManilaDate(project.progressUpdatedAt),
    formatManilaDate(project.createdAt),
  ])
  return toCsv(headers, rows)
}
