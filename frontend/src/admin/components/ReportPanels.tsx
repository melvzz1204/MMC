import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CircleDollarSign,
  Clock,
  FolderKanban,
  Globe,
  Inbox,
  Info,
  ListChecks,
  MousePointerClick,
  PhoneCall,
  Target,
  Users,
} from 'lucide-react'
import { ServiceDemandChart } from './ReportCharts'
import { Badge, Card, EmptyState, cn } from './ui'
import {
  formatCentavos,
  formatDate,
  formatDateTime,
  formatHours,
  graphMoney,
  percent,
} from '../lib/format'

function duration(minutes: number | null): string {
  if (minutes === null) return 'No data'
  if (minutes < 60) return `${Math.round(minutes)} min`
  return `${(minutes / 60).toFixed(1)} hr`
}

function shortDate(value: string | null): string {
  if (!value) return 'Not set'
  return formatDate(value, 'Not set').replace(/\s\d{4}$/, '')
}

type KpiTone = 'blue' | 'navy' | 'green' | 'gold' | 'red'

type KpiCardData = {
  label: string
  value: string
  icon: typeof Inbox
  tone: KpiTone
  status: { label: string; tone: KpiTone | 'amber' | 'neutral' }
  stats: Array<{ label: string; value: string }>
  meter?: { value: number; tone: KpiTone; label: string; display: string }
  textValue?: boolean
}

const kpiIconTones: Record<KpiTone, string> = {
  blue: 'bg-blue/10 text-blue ring-blue/15',
  navy: 'bg-ink/[0.06] text-ink ring-ink/10',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  gold: 'bg-gold/20 text-ink ring-gold/40',
  red: 'bg-red-50 text-red-700 ring-red-600/15',
}

const kpiStatusTones: Record<KpiTone | 'amber' | 'neutral', string> = {
  blue: 'bg-blue/10 text-blue-deep',
  navy: 'bg-ink/[0.06] text-ink',
  green: 'bg-emerald-50 text-emerald-800',
  gold: 'bg-gold/25 text-ink',
  amber: 'bg-gold/25 text-ink',
  red: 'bg-red-50 text-red-700',
  neutral: 'bg-canvas text-steel',
}

const kpiMeterTones: Record<KpiTone, string> = {
  blue: 'bg-blue',
  navy: 'bg-ink',
  green: 'bg-emerald-600',
  gold: 'bg-gold',
  red: 'bg-red-600',
}

export function KpiGrid({ report }: { report: any }) {
  const k = report.kpis
  const finance = report.meta.canViewFinancials
  const decided = k.wonCount + k.lostCount
  const responseOnTarget =
    k.firstResponseMinutesMedian !== null && k.firstResponseMinutesMedian <= k.firstResponseTargetMinutes
  const activeStages = report.pipeline.filter((stage: any) => stage.count > 0).length
  const pipelineCoverage = k.pipelineValueCoverage ?? 0

  const cards: KpiCardData[] = [
    {
      label: 'New leads',
      value: String(k.newLeads),
      icon: Inbox,
      tone: 'blue',
      status:
        k.uncontactedLeads > 0
          ? { label: `${k.uncontactedLeads} waiting`, tone: 'amber' }
          : { label: 'All contacted', tone: 'green' },
      stats: [
        { label: 'Uncontacted', value: String(k.uncontactedLeads) },
        {
          label: 'Oldest waiting',
          value: k.uncontactedLeads > 0 ? formatHours(k.oldestUncontactedHours) : 'None',
        },
      ],
    },
    {
      label: 'Median first response',
      value: duration(k.firstResponseMinutesMedian),
      icon: PhoneCall,
      tone: 'navy',
      textValue: k.firstResponseMinutesMedian === null,
      status:
        k.firstResponseMinutesMedian === null
          ? { label: 'No responses', tone: 'neutral' }
          : responseOnTarget
            ? { label: 'On target', tone: 'green' }
            : { label: 'Over target', tone: 'red' },
      meter:
        k.firstResponseContactedCount > 0
          ? {
              value: (k.firstResponseWithinTarget / k.firstResponseContactedCount) * 100,
              tone: responseOnTarget ? 'green' : 'red',
              label: 'Within target',
              display: `${k.firstResponseWithinTarget} of ${k.firstResponseContactedCount}`,
            }
          : undefined,
      stats: [
        { label: 'Target', value: duration(k.firstResponseTargetMinutes) },
        { label: 'Contacted', value: String(k.firstResponseContactedCount) },
      ],
    },
    {
      label: 'Open pipeline',
      value: String(k.pipelineCount),
      icon: BarChart3,
      tone: 'navy',
      status:
        k.pipelineCount === 0
          ? { label: 'No open leads', tone: 'neutral' }
          : pipelineCoverage >= 80
            ? { label: `${pipelineCoverage}% valued`, tone: 'green' }
            : { label: `${pipelineCoverage}% valued`, tone: 'amber' },
      stats: [
        {
          label: 'Estimated value',
          value: finance ? formatCentavos(k.pipelineValueCentavos ?? 0, { compact: true }) : 'Hidden',
        },
        { label: 'Active stages', value: `${activeStages} of ${report.pipeline.length}` },
      ],
    },
    {
      label: 'Win rate',
      value: k.winRate === null ? 'No decisions' : `${k.winRate}%`,
      icon: Target,
      tone: 'green',
      textValue: k.winRate === null,
      status: decided > 0 ? { label: `${decided} decided`, tone: 'neutral' } : { label: 'No outcomes', tone: 'neutral' },
      stats: [
        { label: 'Won', value: String(k.wonCount) },
        { label: 'Lost', value: String(k.lostCount) },
      ],
    },
    {
      label: 'Won value',
      value: finance ? formatCentavos(k.wonValueCentavos ?? 0, { compact: true }) : 'Hidden for your role',
      icon: CircleDollarSign,
      tone: 'gold',
      textValue: !finance,
      status: !finance
        ? { label: 'Restricted', tone: 'neutral' }
        : k.wonCount > 0
          ? { label: `${k.wonCount} won`, tone: 'green' }
          : { label: 'No wins yet', tone: 'neutral' },
      stats: [
        { label: 'Won leads', value: String(k.wonCount) },
        { label: 'Win rate', value: percent(k.winRate) },
      ],
    },
    {
      label: 'Follow-ups overdue',
      value: String(k.overdueFollowUps),
      icon: Clock,
      tone: k.overdueFollowUps > 0 ? 'red' : 'navy',
      status:
        k.overdueFollowUps > 0
          ? { label: 'Action needed', tone: 'red' }
          : { label: 'Up to date', tone: 'green' },
      stats: [
        { label: 'Open leads', value: String(k.openLeads) },
        { label: 'Uncontacted', value: String(k.uncontactedLeads) },
      ],
    },
    {
      label: 'Active projects',
      value: String(k.activeProjects),
      icon: FolderKanban,
      tone: k.projectsAtRisk > 0 ? 'red' : 'blue',
      status:
        k.projectsAtRisk > 0
          ? { label: 'Needs attention', tone: 'red' }
          : { label: 'On track', tone: 'green' },
      stats: [
        { label: 'At risk', value: String(k.projectsAtRisk) },
        { label: 'Overdue milestones', value: String(k.overdueMilestones) },
      ],
    },
    {
      label: 'Delivery watch',
      value: String(k.overdueTasks),
      icon: ListChecks,
      tone: k.overdueTasks > 0 ? 'red' : k.projectsNeedingUpdate > 0 ? 'gold' : 'navy',
      status:
        k.overdueTasks > 0
          ? { label: 'Tasks overdue', tone: 'red' }
          : k.projectsNeedingUpdate > 0
            ? { label: 'Updates needed', tone: 'amber' }
            : { label: 'On schedule', tone: 'green' },
      stats: [
        { label: 'Projects need update', value: String(k.projectsNeedingUpdate) },
        { label: 'Overdue milestones', value: String(k.overdueMilestones) },
      ],
    },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon
        return (
          <Card
            key={card.label}
            className="flex flex-col p-5 transition-colors duration-200 hover:border-blue/30"
          >
            <div className="flex items-start justify-between gap-3">
              <span
                className={cn(
                  'grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ring-inset',
                  kpiIconTones[card.tone],
                )}
              >
                <Icon className="h-[1.05rem] w-[1.05rem]" aria-hidden="true" />
              </span>
              <span
                className={cn(
                  'mt-0.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1 text-[0.6rem] font-bold uppercase tracking-[0.08em]',
                  kpiStatusTones[card.status.tone],
                )}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                {card.status.label}
              </span>
            </div>

            <h3 className="mt-3.5 text-[0.67rem] font-bold uppercase leading-snug tracking-[0.13em] text-steel">
              {card.label}
            </h3>
            <p
              className={cn(
                'mt-1.5 font-display font-extrabold text-ink',
                card.textValue
                  ? 'text-[1.55rem] leading-[1.1]'
                  : 'text-[2.15rem] leading-none tracking-tight tabular-nums',
              )}
            >
              {card.value}
            </p>

            {card.meter && (
              <div className="mt-3.5">
                <div className="flex items-center justify-between gap-3 text-[0.65rem] font-semibold text-steel">
                  <span>{card.meter.label}</span>
                  <span className="tabular-nums text-ink">{card.meter.display}</span>
                </div>
                <div
                  role="progressbar"
                  aria-label={card.meter.label}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(card.meter.value)}
                  aria-valuetext={card.meter.display}
                  className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-canvas"
                >
                  <div
                    className={cn('h-full rounded-full', kpiMeterTones[card.meter.tone])}
                    style={{ width: `${Math.min(100, Math.max(0, card.meter.value))}%` }}
                  />
                </div>
              </div>
            )}

            <div className="mt-auto pt-4">
              <dl className="space-y-2 border-t border-line/80 pt-3">
                {card.stats.map((stat) => (
                  <div key={stat.label} className="flex items-baseline justify-between gap-3">
                    <dt className="text-xs leading-snug text-steel">{stat.label}</dt>
                    <dd className="shrink-0 text-sm font-semibold leading-tight tabular-nums text-ink">
                      {stat.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </Card>
        )
      })}
    </div>
  )
}

export function InsightsPanel({ insights }: { insights: any[] }) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-blue">Needs attention</p>
          <h2 className="mt-1 font-display text-2xl font-bold uppercase leading-none text-ink">Action queue</h2>
        </div>
        <Badge tone="neutral">{insights.length} signal{insights.length === 1 ? '' : 's'}</Badge>
      </div>
      <ul className="mt-4 space-y-2.5">
        {insights.map((insight) => {
          const warning = insight.severity === 'warning'
          return (
            <li key={insight.id}>
              <Link
                to={`/admin${insight.href}`}
                className={cn(
                  'group flex items-start gap-3 rounded-lg border p-3.5 transition-colors',
                  warning
                    ? 'border-gold/60 bg-gold/10 hover:border-gold hover:bg-gold/15'
                    : 'border-line bg-canvas/60 hover:border-blue/30 hover:bg-blue/5',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full',
                    warning ? 'bg-gold text-ink' : 'bg-blue/10 text-blue',
                  )}
                >
                  {warning ? (
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Info className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold leading-snug text-ink">{insight.title}</span>
                  <span className="mt-1 block text-xs leading-relaxed text-steel">{insight.detail}</span>
                </span>
                <ArrowUpRight
                  className="mt-1 h-4 w-4 shrink-0 text-steel transition group-hover:text-blue"
                  aria-hidden="true"
                />
              </Link>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

export function PipelineChart({ pipeline, finance }: { pipeline: any[]; finance: boolean }) {
  const data = pipeline.map((stage: any) => ({
    name: stage.label,
    count: stage.count,
    value: stage.valueCentavos ?? 0,
    withValue: stage.withValue,
  }))
  return (
    <Card className="p-5 sm:p-6">
      <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-blue">Sales pipeline</p>
      <h2 className="mt-1 font-display text-2xl font-bold uppercase leading-none text-ink">Open leads by stage</h2>
      <div className="mt-4 h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e5ebf1" />
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#5b6a79' }} axisLine={false} tickLine={false} />
            <YAxis
              type="category"
              dataKey="name"
              width={92}
              tick={{ fontSize: 11, fill: '#334155' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(value: any, _name: any, item: any) => [
                finance ? `${value} leads · ${formatCentavos(item.payload.value, { compact: true })}` : `${value} leads`,
                'Open',
              ]}
              contentStyle={{ borderRadius: 10, borderColor: '#d9e2ea', fontSize: 12 }}
            />
            <Bar dataKey="count" fill="#0b5cad" radius={[0, 6, 6, 0]} maxBarSize={26} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {!finance && <p className="mt-1 text-xs text-steel">Pipeline monetary values are hidden for your role.</p>}
    </Card>
  )
}

export function TrendChart({ trend }: { trend: any }) {
  const points = trend.points.map((point: any) => ({
    label: shortDate(point.bucketStart),
    New: point.newLeads,
    Contacted: point.contacted,
  }))
  return (
    <Card className="p-5 sm:p-6">
      <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-blue">Demand over time</p>
      <h2 className="mt-1 font-display text-2xl font-bold uppercase leading-none text-ink">
        New leads by {trend.unit}
      </h2>
      {points.length === 0 ? (
        <p className="mt-6 text-sm text-steel">No leads were created in this period.</p>
      ) : (
        <div className="mt-4 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
              <defs>
                <linearGradient id="leadFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0b5cad" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#0b5cad" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5ebf1" />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5b6a79' }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5b6a79' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#d9e2ea', fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Area type="monotone" dataKey="New" stroke="#0b5cad" strokeWidth={2} fill="url(#leadFill)" />
              <Area type="monotone" dataKey="Contacted" stroke="#b98912" strokeWidth={2} fill="transparent" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  )
}

export function WinLossCard({ kpis, finance }: { kpis: any; finance: boolean }) {
  const total = kpis.wonCount + kpis.lostCount
  const data = [
    { name: 'Won', value: kpis.wonCount, color: '#0f766e' },
    { name: 'Lost', value: kpis.lostCount, color: '#d97706' },
  ]
  return (
    <Card className="flex flex-col p-5 sm:p-6">
      <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-blue">Outcomes</p>
      <h2 className="mt-1 font-display text-2xl font-bold uppercase leading-none text-ink">Won vs lost</h2>
      {total === 0 ? (
        <p className="mt-6 text-sm text-steel">No won or lost decisions were recorded in this period.</p>
      ) : (
        <>
          <div className="mt-1 h-44">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" innerRadius={46} outerRadius={68} paddingAngle={3}>
                  {data.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#d9e2ea', fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-canvas p-3">
              <dt className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-steel">Won</dt>
              <dd className="mt-1 font-display text-2xl font-bold text-ink">{kpis.wonCount}</dd>
              {finance && <dd className="text-xs text-steel">{formatCentavos(kpis.wonValueCentavos ?? 0, { compact: true })}</dd>}
            </div>
            <div className="rounded-lg bg-canvas p-3">
              <dt className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-steel">Lost</dt>
              <dd className="mt-1 font-display text-2xl font-bold text-ink">{kpis.lostCount}</dd>
              <dd className="text-xs text-steel">Win rate {percent(kpis.winRate)}</dd>
            </div>
          </dl>
        </>
      )}
    </Card>
  )
}

export function ServiceDemandCard({ data, finance }: { data: any[]; finance: boolean }) {
  return (
    <Card className="p-5 sm:p-6">
      <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-blue">Service mix</p>
      <h2 className="mt-1 font-display text-2xl font-bold uppercase leading-none text-ink">Demand by service</h2>
      <div className="mt-4">
        <ServiceDemandChart data={data} finance={finance} />
      </div>
    </Card>
  )
}

function BarList({
  title,
  eyebrow,
  rows,
  formatValue,
}: {
  title: string
  eyebrow: string
  rows: Array<{ label: string; count: number; secondary?: string }>
  formatValue?: (row: any) => string
}) {
  const max = Math.max(1, ...rows.map((row) => row.count))
  return (
    <Card className="p-5 sm:p-6">
      <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-blue">{eyebrow}</p>
      <h2 className="mt-1 font-display text-2xl font-bold uppercase leading-none text-ink">{title}</h2>
      {rows.length === 0 ? (
        <p className="mt-5 text-sm text-steel">Nothing recorded in this period yet.</p>
      ) : (
        <ul className="mt-4 space-y-3.5">
          {rows.map((row) => (
            <li key={row.label}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium text-ink">{row.label}</span>
                <span className="shrink-0 text-xs font-semibold text-steel">
                  {formatValue ? formatValue(row) : row.count}
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-canvas">
                <div
                  className="h-full rounded-full bg-blue"
                  style={{ width: `${Math.max(4, Math.round((row.count / max) * 100))}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function SourceList({ sources, finance }: { sources: any[]; finance: boolean }) {
  return (
    <BarList
      eyebrow="Attribution"
      title="Leads by source"
      rows={sources.map((source) => ({
        label: source.label,
        count: source.count,
        secondary: finance && source.wonValueCentavos ? formatCentavos(source.wonValueCentavos, { compact: true }) : undefined,
      }))}
      formatValue={(row) => (row.secondary ? `${row.count} · ${row.secondary}` : String(row.count))}
    />
  )
}

export function LocationList({ locations }: { locations: any[] }) {
  return (
    <BarList
      eyebrow="Coverage"
      title="Top project locations"
      rows={locations.map((location) => ({ label: location.location, count: location.count }))}
    />
  )
}

export function LossReasonsList({ reasons, finance }: { reasons: any[]; finance: boolean }) {
  return (
    <BarList
      eyebrow="Learnings"
      title="Why leads are lost"
      rows={reasons.map((reason) => ({
        label: reason.label,
        count: reason.count,
        secondary: finance && reason.valueCentavos ? formatCentavos(reason.valueCentavos, { compact: true }) : undefined,
      }))}
      formatValue={(row) => (row.secondary ? `${row.count} · ${row.secondary}` : String(row.count))}
    />
  )
}

export function DataQualityCard({ quality }: { quality: any }) {
  const rows = [
    { label: 'Leads missing estimated value', value: quality.leadsMissingEstimatedValue, of: quality.leadsInPeriod },
    { label: 'Open leads without next follow-up', value: quality.openLeadsWithoutFollowUp },
    { label: 'Active projects missing contract value', value: quality.activeProjectsMissingContractValue },
    { label: 'Active projects missing target end date', value: quality.activeProjectsMissingTargetDate },
  ]
  return (
    <Card className="p-5 sm:p-6">
      <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-blue">Reporting confidence</p>
      <h2 className="mt-1 font-display text-2xl font-bold uppercase leading-none text-ink">Data completeness</h2>
      <ul className="mt-4 space-y-3">
        {rows.map((row) => (
          <li key={row.label} className="flex items-start justify-between gap-4 border-b border-line pb-3 last:border-0 last:pb-0">
            <span className="text-sm text-steel">{row.label}</span>
            <span className="shrink-0 font-display text-2xl font-bold leading-none text-ink">
              {row.value}
              {row.of !== undefined && <span className="ml-1 font-sans text-xs font-medium text-steel">of {row.of}</span>}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs leading-relaxed text-steel">
        Low coverage can make pipeline value, win rate, and project risk reports look smaller than reality. Update the
        missing fields before relying on the totals.
      </p>
    </Card>
  )
}

export function ProjectHealthTable({ projects }: { projects: any[] }) {
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div>
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-blue">Delivery</p>
          <h2 className="mt-1 font-display text-2xl font-bold uppercase leading-none text-ink">Project health watchlist</h2>
        </div>
        <Link to="/admin/projects?active=1" className="text-xs font-bold uppercase tracking-[0.12em] text-blue hover:underline">
          All active projects
        </Link>
      </div>
      {projects.length === 0 ? (
        <div className="p-5 sm:p-6">
          <EmptyState title="No active projects" description="Convert a won lead or create a project to start tracking delivery." />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="dash-table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Stage</th>
                <th>Manager</th>
                <th>Next milestone</th>
                <th>Open / overdue tasks</th>
                <th>Last update</th>
                <th>Risk</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => (
                <tr key={project.id}>
                  <td>
                    <Link to={`/admin/projects/${project.id}`} className="font-semibold text-ink hover:text-blue">
                      {project.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-steel">
                      {project.code} · {project.clientName}
                    </p>
                  </td>
                  <td>
                    <Badge tone="blue">{project.stageLabel}</Badge>
                  </td>
                  <td className="text-ink">{project.managerName ?? 'Unassigned'}</td>
                  <td>
                    {project.nextMilestone ? (
                      <>
                        <p className="font-medium text-ink">{project.nextMilestone.title}</p>
                        <p className="text-xs text-steel">{formatDate(project.nextMilestone.dueAt, 'No due date')}</p>
                      </>
                    ) : (
                      <span className="text-steel">No open milestone</span>
                    )}
                  </td>
                  <td>
                    <span className={project.overdueTasks > 0 ? 'font-semibold text-red-700' : 'text-ink'}>
                      {project.openTasks} / {project.overdueTasks}
                    </span>
                  </td>
                  <td>
                    <p className="text-ink">{formatDateTime(project.progressUpdatedAt)}</p>
                    <p className="text-xs text-steel">{project.daysSinceUpdate} day{project.daysSinceUpdate === 1 ? '' : 's'} ago</p>
                  </td>
                  <td>
                    {project.isAtRisk ? (
                      <div className="flex flex-wrap gap-1.5">
                        {project.riskReasons.map((reason: string) => (
                          <Badge key={reason} tone="red">
                            {reason}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <Badge tone="green">On track</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

export function WorkQueuePanel({ report }: { report: any }) {
  const q = report.workQueue
  const items = [
    { label: 'Uncontacted leads', value: q.uncontactedLeads, to: '/admin/leads?uncontacted=1', icon: Inbox },
    { label: 'Overdue follow-ups', value: q.overdueFollowUps, to: '/admin/leads?followUp=overdue', icon: Clock },
    { label: 'Leads with no follow-up', value: q.openLeadsWithoutFollowUp, to: '/admin/leads?followUp=none', icon: ListChecks },
    { label: 'Overdue tasks', value: q.overdueTasks, to: '/admin/tasks?overdue=1', icon: ListChecks },
    { label: 'Overdue milestones', value: q.overdueMilestones, to: '/admin/projects?active=1', icon: FolderKanban },
    { label: 'Projects needing update', value: q.projectsNeedingUpdate, to: '/admin/projects?active=1', icon: FolderKanban },
  ]
  return (
    <Card className="p-5 sm:p-6">
      <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-blue">Your next actions</p>
      <h2 className="mt-1 font-display text-2xl font-bold uppercase leading-none text-ink">Work queues</h2>
      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <Link
              key={item.label}
              to={item.to}
              className={cn(
                'flex items-center justify-between gap-3 rounded-lg border px-3.5 py-3 text-sm transition-colors',
                item.value > 0 ? 'border-line bg-white hover:border-blue/35 hover:bg-blue/5' : 'border-line/70 bg-canvas/40 text-steel',
              )}
            >
              <span className="flex items-center gap-2.5">
                <Icon className={cn('h-4 w-4', item.value > 0 ? 'text-blue' : 'text-steel')} aria-hidden="true" />
                {item.label}
              </span>
              <span className={cn('font-display text-2xl font-bold leading-none', item.value > 0 ? 'text-ink' : 'text-steel/60')}>
                {item.value}
              </span>
            </Link>
          )
        })}
      </div>
    </Card>
  )
}

function MiniBarRows({
  rows,
  emptyText,
}: {
  rows: Array<{ label: string; count: number }>
  emptyText: string
}) {
  const max = Math.max(1, ...rows.map((row) => row.count))
  if (rows.length === 0) return <p className="mt-3 text-sm text-steel">{emptyText}</p>
  return (
    <ul className="mt-3 space-y-3">
      {rows.map((row) => (
        <li key={row.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 break-words font-medium text-ink">{row.label}</span>
            <span className="shrink-0 text-xs font-semibold text-steel">{row.count}</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-canvas">
            <div
              className="h-full rounded-full bg-blue"
              style={{ width: `${Math.max(4, Math.round((row.count / max) * 100))}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function WebsiteTrafficPanel({ website }: { website: any }) {
  if (!website) return null
  const stats = [
    { label: 'Page views', value: website.pageViews, icon: Globe },
    { label: 'Unique visitors', value: website.uniqueVisitors, icon: Users },
    { label: 'CTA clicks', value: website.ctaClicks, icon: MousePointerClick },
    { label: 'Quote requests', value: website.quoteSubmits, icon: Inbox },
  ]
  const points = (website.trend?.points ?? []).map((point: any) => ({
    label: shortDate(point.bucketStart),
    Views: point.views,
    Visitors: point.visitors,
  }))
  const hasData = website.pageViews > 0 || website.ctaClicks > 0 || website.quoteSubmits > 0

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-blue">Website analytics</p>
          <h2 className="mt-1 font-display text-2xl font-bold uppercase leading-none text-ink">
            Visitors and button clicks
          </h2>
        </div>
        <p className="max-w-md text-xs leading-relaxed text-steel">
          First-party analytics only. Events are recorded from the public website after a visitor
          accepts analytics cookies. Admin pages are never tracked.
        </p>
      </div>

      {!hasData ? (
        <p className="mt-5 rounded-lg border border-dashed border-line bg-canvas/50 p-4 text-sm leading-relaxed text-steel">
          No consented website analytics events were recorded in this period yet. The cookie banner
          on the public site collects permission before any visit, click, or quote event is sent.
        </p>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => {
              const Icon = stat.icon
              return (
                <div key={stat.label} className="rounded-lg border border-line bg-canvas/45 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[0.62rem] font-bold uppercase tracking-[0.14em] text-steel">{stat.label}</p>
                    <Icon className="h-4 w-4 text-blue" aria-hidden="true" />
                  </div>
                  <p className="mt-2 font-display text-3xl font-extrabold leading-none text-ink">{stat.value}</p>
                </div>
              )
            })}
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-[0.65rem] font-bold uppercase tracking-[0.14em] text-steel">
                Page views by {website.trend?.unit ?? 'week'}
              </p>
              {points.length === 0 ? (
                <p className="mt-3 text-sm text-steel">No page views in this period.</p>
              ) : (
                <div className="mt-2 h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5ebf1" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#5b6a79' }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5b6a79' }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ borderRadius: 10, borderColor: '#d9e2ea', fontSize: 12 }} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="Views" fill="#0b5cad" radius={[5, 5, 0, 0]} maxBarSize={30} />
                      <Bar dataKey="Visitors" fill="#f4c542" radius={[5, 5, 0, 0]} maxBarSize={30} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
            <div className="lg:col-span-4">
              <p className="text-[0.65rem] font-bold uppercase tracking-[0.14em] text-steel">Top button clicks</p>
              <MiniBarRows
                rows={(website.topCtas ?? []).map((row: any) => ({
                  label: row.label.replaceAll('_', ' '),
                  count: row.count,
                }))}
                emptyText="No button clicks recorded yet."
              />
            </div>
            <div className="lg:col-span-3">
              <p className="text-[0.65rem] font-bold uppercase tracking-[0.14em] text-steel">Traffic sources</p>
              <MiniBarRows
                rows={(website.sources ?? []).map((row: any) => ({
                  label: row.source === 'direct' ? 'Direct' : row.source,
                  count: row.count,
                }))}
                emptyText="No traffic sources recorded yet."
              />
            </div>
          </div>
        </>
      )}
    </Card>
  )
}

export function ReportSection({
  title,
  description,
  action,
  children,
}: {
  title: string
  description?: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-blue">{title}</p>
          {description && <p className="mt-1 text-sm text-steel">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export { graphMoney }
