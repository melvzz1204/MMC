import { Router } from 'express'
import { requirePermission } from '../../utils/access'
import { asyncHandler } from '../../utils/asyncHandler'
import { recordAudit } from '../../services/audit.service'
import { exportLeadsCsv, exportProjectsCsv, getOverviewReport } from './report.service'
import type { AuthContext } from '../../types/auth'

function download(res: any, filename: string, csv: string) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
  res.setHeader('Cache-Control', 'private, no-store')
  res.send(csv)
}

export function createReportRouter() {
  const router = Router()

  router.get(
    '/overview',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'reports.view')
      const data = await getOverviewReport(req.auth!, req.query as Record<string, unknown>)
      res.setHeader('Cache-Control', 'private, no-store')
      res.json({ success: true, data })
    }),
  )

  router.get(
    '/leads.csv',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'reports.export')
      const csv = await exportLeadsCsv(req.auth!)
      await recordAudit({
        actor: req.auth!.user,
        action: 'export.leads',
        entityType: 'report',
        entityId: 'leads.csv',
        summary: 'Exported leads CSV.',
      }).catch(() => undefined)
      download(res, 'mmc-leads.csv', csv)
    }),
  )

  router.get(
    '/projects.csv',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'reports.export')
      const csv = await exportProjectsCsv(req.auth!)
      await recordAudit({
        actor: req.auth!.user,
        action: 'export.projects',
        entityType: 'report',
        entityId: 'projects.csv',
        summary: 'Exported projects CSV.',
      }).catch(() => undefined)
      download(res, 'mmc-projects.csv', csv)
    }),
  )

  return router
}

export type { AuthContext }
