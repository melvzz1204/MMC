import { Router } from 'express'
import {
  inviteUserSchema,
  lossReasonCreateSchema,
  lossReasonUpdateSchema,
  settingsUpdateSchema,
  userUpdateSchema,
} from '@mmc/shared'
import type { AppConfig } from '../../config/env'
import { validateBody } from '../../middleware/auth'
import { requirePermission } from '../../utils/access'
import { AppError } from '../../utils/AppError'
import { asyncHandler } from '../../utils/asyncHandler'
import { clientIp } from '../../utils/ids'
import {
  createLossReason,
  getSettingsData,
  inviteTeamMember,
  listAuditLogs,
  listLossReasons,
  listUserOptions,
  listUsers,
  updateLossReason,
  updateSettingsData,
  updateTeamMember,
} from './admin.service'

export function createAdminRouter({ config }: { config: AppConfig }) {
  const router = Router()

  router.get(
    '/users/options',
    asyncHandler(async (_req, res) => {
      const data = await listUserOptions()
      res.json({ success: true, data })
    }),
  )

  router.get(
    '/users',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'users.invite')
      const data = await listUsers()
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/users/invite',
    validateBody(inviteUserSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'users.invite')
      const data = await inviteTeamMember(req.auth!, req.body, {
        appBaseUrl: config.appBaseUrl,
        isProduction: config.isProduction,
        ip: clientIp(req),
      })
      res.status(201).json({ success: true, data })
    }),
  )

  router.patch(
    '/users/:id',
    validateBody(userUpdateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'users.manage')
      const data = await updateTeamMember(req.auth!, String(req.params.id), req.body, clientIp(req))
      res.json({ success: true, data })
    }),
  )

  router.get(
    '/settings',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'settings.view')
      const data = await getSettingsData()
      res.json({
        success: true,
        data: { ...data, canManage: req.auth!.user.permissions.includes('settings.manage') },
      })
    }),
  )

  router.patch(
    '/settings',
    validateBody(settingsUpdateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'settings.manage')
      const data = await updateSettingsData(req.auth!, req.body, clientIp(req))
      res.json({ success: true, data })
    }),
  )

  router.get(
    '/loss-reasons',
    asyncHandler(async (req, res) => {
      const includeInactive =
        req.query.includeInactive === '1' && req.auth!.user.permissions.includes('settings.manage')
      const data = await listLossReasons(includeInactive)
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/loss-reasons',
    validateBody(lossReasonCreateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'settings.manage')
      const data = await createLossReason(req.auth!, req.body, clientIp(req))
      res.status(201).json({ success: true, data })
    }),
  )

  router.patch(
    '/loss-reasons/:id',
    validateBody(lossReasonUpdateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'settings.manage')
      const data = await updateLossReason(req.auth!, String(req.params.id), req.body, clientIp(req))
      res.json({ success: true, data })
    }),
  )

  router.get(
    '/audit-logs',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'audit.view')
      const data = await listAuditLogs(req.query as { page?: unknown; limit?: unknown })
      res.json({ success: true, data })
    }),
  )

  return router
}

export function assertConfig(value: AppConfig | undefined): AppConfig {
  if (!value) throw new AppError('Server configuration is missing.', { status: 500, code: 'CONFIG_ERROR' })
  return value
}
