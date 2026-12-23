import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CalendarDays, Download, RefreshCw } from 'lucide-react'
import { ApiError, apiFetch, downloadCsv } from '../lib/api'
import { useAuth } from '../lib/auth'
import { manilaDaysAgo, manilaMonthStart, manilaToday, reportQuery } from '../lib/reportDates'
import {
  DataQualityCard,
  InsightsPanel,
  KpiGrid,
  PipelineChart,
  ProjectHealthTable,
  ServiceDemandCard,
  TrendChart,
  WebsiteTrafficPanel,
  WinLossCard,
  WorkQueuePanel,
} from '../components/ReportPanels'
import { Button, ErrorState, LoadingState, Notice, PageHeader, buttonClass } from '../components/ui'

export function ReportRangeControls({
  from,
  to,
  setFrom,
  setTo,
  onApply,
}: {
  from: string
  to: string
  setFrom: (value: string) => void
  setTo: (value: string) => void
  onApply: (nextFrom?: string, nextTo?: string) => void
}) {
  return (
    <form
      className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4 shadow-card lg:flex-row lg:items-end"
      onSubmit={(event) => {
        event.preventDefault()
        onApply(from, to)
      }}
    >
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-steel lg:pb-2.5">
        <CalendarDays className="h-4 w-4 text-blue" aria-hidden="true" />
        Period
      </div>
      <div className="grid flex-1 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label htmlFor="report-from" className="mb-1.5 block text-[0.65rem] font-bold uppercase tracking-[0.12em] text-steel">
            From
          </label>
          <input
            id="report-from"
            type="date"
            className="dash-input"
            value={from}
            max={to || undefined}
            onChange={(event) => setFrom(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="report-to" className="mb-1.5 block text-[0.65rem] font-bold uppercase tracking-[0.12em] text-steel">
            To
          </label>
          <input
            id="report-to"
            type="date"
            className="dash-input"
            value={to}
            min={from || undefined}
            onChange={(event) => setTo(event.target.value)}
          />
        </div>
        <Button type="submit" variant="navy" className="min-h-10">
          Apply
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={buttonClass('outline', 'min-h-9 px-3 text-[0.68rem]')}
          onClick={() => {
            setFrom(manilaDaysAgo(6))
            setTo(manilaToday())
            onApply(manilaDaysAgo(6), manilaToday())
          }}
        >
          Last 7 days
        </button>
        <button
          type="button"
          className={buttonClass('outline', 'min-h-9 px-3 text-[0.68rem]')}
          onClick={() => {
            setFrom(manilaDaysAgo(29))
            setTo(manilaToday())
            onApply(manilaDaysAgo(29), manilaToday())
          }}
        >
          Last 30 days
        </button>
        <button
          type="button"
          className={buttonClass('outline', 'min-h-9 px-3 text-[0.68rem]')}
          onClick={() => {
            setFrom(manilaMonthStart())
            setTo(manilaToday())
            onApply(manilaMonthStart(), manilaToday())
          }}
        >
          This month
        </button>
      </div>
    </form>
  )
}

export function OverviewPage() {
  const { user, can } = useAuth()
  const [from, setFrom] = useState(manilaDaysAgo(29))
  const [to, setTo] = useState(manilaToday())
  const [applied, setApplied] = useState({ from, to })
  const [exporting, setExporting] = useState('')
  const [exportError, setExportError] = useState('')

  const query = useQuery({
    queryKey: ['report', 'overview', applied.from, applied.to],
    queryFn: () => apiFetch(`/reports/overview${reportQuery(applied.from, applied.to)}`),
  })

  function applyRange(nextFrom = from, nextTo = to) {
    setApplied({ from: nextFrom, to: nextTo })
  }

  async function exportCsv(kind: 'leads' | 'projects') {
    setExportError('')
    setExporting(kind)
    try {
      await downloadCsv(`/reports/${kind}.csv`, `mmc-${kind}.csv`)
    } catch (caught) {
      setExportError(caught instanceof ApiError ? caught.message : 'Could not export the CSV file.')
    } finally {
      setExporting('')
    }
  }

  const report = query.data

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operations overview"
        title={`Good day, ${user?.fullName.split(' ')[0] ?? 'team'}.`}
        description="What came in, what needs a follow-up, and where delivery needs attention."
        actions={
          can('reports.export') ? (
            <>
              <button type="button" className={buttonClass('outline')} onClick={() => exportCsv('leads')} disabled={exporting !== ''}>
                <Download className="h-4 w-4" aria-hidden="true" />
                {exporting === 'leads' ? 'Exporting...' : 'Leads CSV'}
              </button>
              <button type="button" className={buttonClass('outline')} onClick={() => exportCsv('projects')} disabled={exporting !== ''}>
                <Download className="h-4 w-4" aria-hidden="true" />
                {exporting === 'projects' ? 'Exporting...' : 'Projects CSV'}
              </button>
            </>
          ) : null
        }
      />

      {exportError && <Notice tone="red">{exportError}</Notice>}

      <ReportRangeControls
        from={from}
        to={to}
        setFrom={setFrom}
        setTo={setTo}
        onApply={applyRange}
      />

      {query.isLoading ? (
        <LoadingState label="Loading the operations snapshot..." />
      ) : query.isError ? (
        <ErrorState
          message={query.error instanceof ApiError ? query.error.message : 'Could not load the overview.'}
          onRetry={() => query.refetch()}
        />
      ) : (
        <>
          <KpiGrid report={report} />
          <div className="grid gap-4 xl:grid-cols-12">
            <div className="xl:col-span-5">
              <InsightsPanel insights={report.insights} />
            </div>
            <div className="xl:col-span-7">
              <WorkQueuePanel report={report} />
            </div>
          </div>
          <div className="grid gap-4 xl:grid-cols-12">
            <div className="xl:col-span-7">
              <PipelineChart pipeline={report.pipeline} finance={report.meta.canViewFinancials} />
            </div>
            <div className="xl:col-span-5">
              <WinLossCard kpis={report.kpis} finance={report.meta.canViewFinancials} />
            </div>
          </div>
          <div className="grid gap-4 xl:grid-cols-12">
            <div className="xl:col-span-7">
              <TrendChart trend={report.trend} />
            </div>
            <div className="xl:col-span-5">
              <ServiceDemandCard data={report.serviceDemand} finance={report.meta.canViewFinancials} />
            </div>
          </div>
          {report.website && <WebsiteTrafficPanel website={report.website} />}
          <ProjectHealthTable projects={report.projectHealth} />
          <div className="grid gap-4 xl:grid-cols-2">
            <DataQualityCard quality={report.dataQuality} />
            <div className="rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
              <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-blue">How to read this</p>
              <h2 className="mt-1 font-display text-2xl font-bold uppercase leading-none text-ink">Quick definitions</h2>
              <ul className="mt-4 space-y-3 text-sm leading-relaxed text-steel">
                <li><strong className="text-ink">New leads:</strong> quote requests and manual leads created in the selected period.</li>
                <li><strong className="text-ink">First response:</strong> time from lead creation to the first logged call, email, meeting, or site visit.</li>
                <li><strong className="text-ink">Open pipeline:</strong> leads still in New, Contacted, Qualified, Site Visit, or Proposal Sent.</li>
                <li><strong className="text-ink">Win rate:</strong> won leads divided by won plus lost leads decided in the period.</li>
                <li><strong className="text-ink">Won value:</strong> contract value of the converted project where available, otherwise the lead estimate.</li>
                <li><strong className="text-ink">At-risk project:</strong> overdue milestone, overdue task, or no progress update inside the configured target.</li>
              </ul>
              <button
                type="button"
                className={buttonClass('ghost', 'mt-4 min-h-9 px-0 text-[0.68rem]')}
                onClick={() => query.refetch()}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh snapshot
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
