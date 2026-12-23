import { Router } from 'express'
import { taskCreateSchema, taskUpdateSchema } from '@mmc/shared'
import { validateBody } from '../../middleware/auth'
import { requirePermission } from '../../utils/access'
import { asyncHandler } from '../../utils/asyncHandler'
import { clientIp } from '../../utils/ids'
import { createTask, deleteTask, listTasks, updateTask } from './task.service'

export function createTaskRouter() {
  const router = Router()

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'tasks.view')
      const data = await listTasks(req.auth!, req.query as Record<string, unknown>)
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/',
    validateBody(taskCreateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'tasks.edit')
      const data = await createTask(req.auth!, req.body, clientIp(req))
      res.status(201).json({ success: true, data })
    }),
  )

  router.patch(
    '/:id',
    validateBody(taskUpdateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'tasks.edit')
      const data = await updateTask(req.auth!, String(req.params.id), req.body, clientIp(req))
      res.json({ success: true, data })
    }),
  )

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'tasks.edit')
      await deleteTask(req.auth!, String(req.params.id), clientIp(req))
      res.json({ success: true, data: { message: 'Task deleted.' } })
    }),
  )

  return router
}
