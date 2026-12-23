import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { ApiError, apiFetch, downloadCsv } from '../lib/api'
import { useAuth } from '../lib/auth'
import { manilaDaysAgo, manilaToday, reportQuery } from '../lib/reportDates'
import { ReportRangeControls } from './OverviewPage'
import {
  DataQualityCard,
  InsightsPanel,
  KpiGrid,
  LocationList,
  LossReasonsList,
  PipelineChart,
  ProjectHealthTable,
  ServiceDemandCard,
  SourceList,
  TrendChart,
  WebsiteTrafficPanel,
  WinLossCard,
} from '../components/ReportPanels'
import { ErrorState, LoadingState, Notice, PageHeader, buttonClass } from '../components/ui'

export default function ReportsPage() {
  const { can } = useAuth()
  const [from, setFrom] = useState(manilaDaysAgo(29))
  const [to, setTo] = useState(manilaToday())
  const [applied, setApplied] = useState({ from, to })
  const [exporting, setExporting] = useState('')
  const [exportError, setExportError] = useState('')

  const query = useQuery({
    queryKey: ['report', 'overview', applied.from, applied.to],
    queryFn: () => apiFetch(`/reports/overview${reportQuery(applied.from, applied.to)}`),
  })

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
        eyebrow="Reports"
        title="Performance and delivery."
        description="Demand, conversion, pipeline value, service mix, loss reasons, and project risk for the period you choose."
        actions={
          can('reports.export') ? (
            <>
              <button type="button" className={buttonClass('outline')} onClick={() => exportCsv('leads')} disabled={exporting !== ''}>
                <Download className="h-4 w-4" aria-hidden="true" />
                {exporting === 'leads' ? 'Exporting...' : 'Export leads CSV'}
              </button>
              <button type="button" className={buttonClass('navy')} onClick={() => exportCsv('projects')} disabled={exporting !== ''}>
                <Download className="h-4 w-4" aria-hidden="true" />
                {exporting === 'projects' ? 'Exporting...' : 'Export projects CSV'}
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
        onApply={(nextFrom = from, nextTo = to) => setApplied({ from: nextFrom, to: nextTo })}
      />

      {query.isLoading ? (
        <LoadingState label="Building the report..." />
      ) : query.isError ? (
        <ErrorState
          message={query.error instanceof ApiError ? query.error.message : 'Could not load reports.'}
          onRetry={() => query.refetch()}
        />
      ) : (
        <>
          <KpiGrid report={report} />
          <InsightsPanel insights={report.insights} />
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
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <SourceList sources={report.sources} finance={report.meta.canViewFinancials} />
            <LocationList locations={report.locations} />
            <LossReasonsList reasons={report.lossReasons} finance={report.meta.canViewFinancials} />
          </div>
          <ProjectHealthTable projects={report.projectHealth} />
          <div className="grid gap-4 xl:grid-cols-2">
            <DataQualityCard quality={report.dataQuality} />
            <div className="rounded-xl border border-line bg-white p-5 shadow-card sm:p-6">
              <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-blue">Report scope</p>
              <h2 className="mt-1 font-display text-2xl font-bold uppercase leading-none text-ink">Definitions and limits</h2>
              <ul className="mt-4 space-y-3 text-sm leading-relaxed text-steel">
                <li>
                  Lead activity, demand, service mix, and source charts use leads created inside the selected period.
                </li>
                <li>
                  Win rate and loss reasons use leads marked won or lost inside the selected period. Won value uses the
                  converted project contract value where present, otherwise the lead estimate.
                </li>
                <li>
                  Project health reflects the current active portfolio, not just projects created in the period. Targets
                  are adjusted in Settings.
                </li>
                <li>
                  Staff reports cover only records assigned to or created by that staff member. Financial values require
                  the financial permission.
                </li>
                <li>CSV exports include up to 5,000 records and are written to the audit log.</li>
              </ul>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
