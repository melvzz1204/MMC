import { Router } from 'express'
import {
  activityCreateSchema,
  convertLeadSchema,
  leadCreateSchema,
  leadUpdateSchema,
} from '@mmc/shared'
import { validateBody } from '../../middleware/auth'
import { asyncHandler } from '../../utils/asyncHandler'
import { clientIp } from '../../utils/ids'
import { requirePermission } from '../../utils/access'
import {
  addLeadActivity,
  convertLeadToProject,
  createManualLead,
  getLeadDetail,
  listLeads,
  updateLead,
} from './lead.service'

export function createLeadAdminRouter() {
  const router = Router()

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'leads.view')
      const data = await listLeads(req.auth!, req.query as Record<string, unknown>)
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/',
    validateBody(leadCreateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'leads.edit')
      const data = await createManualLead(req.auth!, req.body, clientIp(req))
      res.status(201).json({ success: true, data })
    }),
  )

  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'leads.view')
      const data = await getLeadDetail(req.auth!, String(req.params.id))
      res.json({ success: true, data })
    }),
  )

  router.patch(
    '/:id',
    validateBody(leadUpdateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'leads.edit')
      const data = await updateLead(req.auth!, String(req.params.id), req.body, clientIp(req))
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/:id/activities',
    validateBody(activityCreateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'leads.edit')
      const data = await addLeadActivity(req.auth!, String(req.params.id), req.body, clientIp(req))
      res.status(201).json({ success: true, data })
    }),
  )

  router.post(
    '/:id/convert',
    validateBody(convertLeadSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'leads.convert')
      const data = await convertLeadToProject(req.auth!, String(req.params.id), req.body, clientIp(req))
      res.status(data.alreadyConverted ? 200 : 201).json({ success: true, data })
    }),
  )

  return router
}
