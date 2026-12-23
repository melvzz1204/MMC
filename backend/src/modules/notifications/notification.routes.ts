import { Router } from 'express'
import { asyncHandler } from '../../utils/asyncHandler'
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/notification.service'

export function createNotificationRouter() {
  const router = Router()

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const data = await listNotifications(
        req.auth!.user.id,
        req.query as Record<string, unknown>,
      )
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/read-all',
    asyncHandler(async (req, res) => {
      const data = await markAllNotificationsRead(req.auth!.user.id)
      res.json({ success: true, data })
    }),
  )

  router.patch(
    '/:id/read',
    asyncHandler(async (req, res) => {
      const data = await markNotificationRead(req.auth!.user.id, String(req.params.id))
      res.json({ success: true, data })
    }),
  )

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const data = await deleteNotification(req.auth!.user.id, String(req.params.id))
      res.json({ success: true, data })
    }),
  )

  return router
}
