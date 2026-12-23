import { Router } from 'express'
import { z } from 'zod'
import { clientUpdateSchema } from '@mmc/shared'
import { validateBody } from '../../middleware/auth'
import { requirePermission } from '../../utils/access'
import { asyncHandler } from '../../utils/asyncHandler'
import { clientIp } from '../../utils/ids'
import { createClient, getClientDetail, listClients, updateClient } from './client.service'

const clientCreateSchema = z.object({
  name: z.string().trim().min(2, 'Enter the client name.').max(140),
  type: z.enum(['company', 'individual']).optional(),
  email: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(240).optional(),
})

export function createClientAdminRouter() {
  const router = Router()

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'clients.view')
      const data = await listClients(req.auth!, req.query as Record<string, unknown>)
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/',
    validateBody(clientCreateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'clients.edit')
      const data = await createClient(req.auth!, req.body, clientIp(req))
      res.status(201).json({ success: true, data })
    }),
  )

  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'clients.view')
      const data = await getClientDetail(req.auth!, String(req.params.id))
      res.json({ success: true, data })
    }),
  )

  router.patch(
    '/:id',
    validateBody(clientUpdateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'clients.edit')
      const data = await updateClient(req.auth!, String(req.params.id), req.body, clientIp(req))
      res.json({ success: true, data })
    }),
  )

  return router
}
