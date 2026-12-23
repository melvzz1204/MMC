import { Router } from 'express'
import {
  activityCreateSchema,
  milestoneCreateSchema,
  milestoneUpdateSchema,
  projectCreateSchema,
  projectUpdateSchema,
} from '@mmc/shared'
import { validateBody } from '../../middleware/auth'
import { requirePermission } from '../../utils/access'
import { AppError } from '../../utils/AppError'
import { asyncHandler } from '../../utils/asyncHandler'
import { clientIp } from '../../utils/ids'
import {
  addMilestone,
  addProjectMember,
  createProject,
  deleteMilestone,
  getProjectDetail,
  listProjects,
  logProjectActivity,
  removeProjectMember,
  updateMilestone,
  updateProject,
} from './project.service'

export function createProjectRouter() {
  const router = Router()

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'projects.view')
      const data = await listProjects(req.auth!, req.query as Record<string, unknown>)
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/',
    validateBody(projectCreateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'projects.edit')
      if (!['admin', 'manager'].includes(req.auth!.user.role)) {
        throw new AppError('Only Admins and Managers can create projects directly.', {
          status: 403,
          code: 'FORBIDDEN',
        })
      }
      const data = await createProject(req.auth!, req.body, clientIp(req))
      res.status(201).json({ success: true, data })
    }),
  )

  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'projects.view')
      const data = await getProjectDetail(req.auth!, String(req.params.id))
      res.json({ success: true, data })
    }),
  )

  router.patch(
    '/:id',
    validateBody(projectUpdateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'projects.edit')
      const data = await updateProject(req.auth!, String(req.params.id), req.body, clientIp(req))
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/:id/activities',
    validateBody(activityCreateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'projects.edit')
      const data = await logProjectActivity(req.auth!, String(req.params.id), req.body, clientIp(req))
      res.status(201).json({ success: true, data })
    }),
  )

  router.post(
    '/:id/milestones',
    validateBody(milestoneCreateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'projects.edit')
      const data = await addMilestone(req.auth!, String(req.params.id), req.body, clientIp(req))
      res.status(201).json({ success: true, data })
    }),
  )

  router.patch(
    '/:id/milestones/:milestoneId',
    validateBody(milestoneUpdateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'projects.edit')
      const data = await updateMilestone(
        req.auth!,
        String(req.params.id),
        String(req.params.milestoneId),
        req.body,
        clientIp(req),
      )
      res.json({ success: true, data })
    }),
  )

  router.delete(
    '/:id/milestones/:milestoneId',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'projects.edit')
      await deleteMilestone(req.auth!, String(req.params.id), String(req.params.milestoneId), clientIp(req))
      res.json({ success: true, data: { message: 'Milestone deleted.' } })
    }),
  )

  router.post(
    '/:id/members',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'projects.manageMembers')
      const userId = typeof req.body?.userId === 'string' ? req.body.userId : ''
      if (!userId) {
        throw new AppError('Choose a team member to add.', {
          status: 400,
          code: 'VALIDATION_ERROR',
          fields: { userId: 'Choose a team member.' },
        })
      }
      const data = await addProjectMember(req.auth!, String(req.params.id), userId, clientIp(req))
      res.status(201).json({ success: true, data })
    }),
  )

  router.delete(
    '/:id/members/:memberId',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'projects.manageMembers')
      const data = await removeProjectMember(req.auth!, String(req.params.id), String(req.params.memberId), clientIp(req))
      res.json({ success: true, data })
    }),
  )

  return router
}
