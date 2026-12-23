import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import request from 'supertest'
import { Client, Job, Lead, LeadStatusHistory, LossReason, Project, User } from '../src/db/models'
import { processAvailableJobs } from '../src/jobs/processor'
import { createQuoteLimiter } from '../src/middleware/rateLimiters'
import {
  createTestContext,
  createTestUser,
  loginAgent,
  resetDatabase,
  startMemoryDatabase,
  stopMemoryDatabase,
  TEST_PASSWORD,
  validQuote,
} from './helpers'

before(async () => {
  await startMemoryDatabase()
})

after(async () => {
  await stopMemoryDatabase()
})

beforeEach(async () => {
  await resetDatabase()
})

const adminHeaders = (csrf: string) => ({ 'x-csrf-token': csrf })

test('GET /api/health reports service status', async () => {
  const { app } = createTestContext()
  const response = await request(app).get('/api/health')
  assert.equal(response.status, 200)
  assert.equal(response.body.status, 'ok')
  assert.equal(typeof response.body.uptime, 'number')
})

test('POST /api/quotes validates, persists, and queues a notification email', async () => {
  const ctx = createTestContext()
  const response = await request(ctx.app).post('/api/quotes').send({
    ...validQuote,
    utmSource: 'facebook',
    source: 'facebook',
  })

  assert.equal(response.status, 201)
  assert.equal(response.body.success, true)
  assert.match(response.body.data.id, /^[0-9a-f-]{36}$/)
  assert.ok(!Number.isNaN(Date.parse(response.body.data.createdAt)))

  const lead = await Lead.findOne({ publicId: response.body.data.id }).lean()
  assert.ok(lead)
  assert.equal(lead.fullName, validQuote.fullName)
  assert.equal(lead.status, 'new')
  assert.equal(lead.source, 'facebook')
  assert.equal(lead.utmSource, 'facebook')
  assert.equal(await LeadStatusHistory.countDocuments({ leadId: lead._id, toStatus: 'new' }), 1)

  const jobs = await Job.find({ status: 'queued' }).lean()
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].type, 'quote.notification')

  const processed = await processAvailableJobs({ mailService: ctx.mail as any, workerId: 'test-worker' })
  assert.equal(processed, 1)
  assert.equal(ctx.mail.sent.length, 1)
  assert.equal(ctx.mail.sent[0].type, 'quote')
  assert.equal(ctx.mail.sent[0].lead.email, validQuote.email)
  assert.equal((await Job.findOne({ _id: jobs[0]._id }).lean())?.status, 'completed')
})

test('POST /api/quotes rejects invalid input, handles honeypot, malformed JSON, and missing routes', async () => {
  const ctx = createTestContext()

  const invalid = await request(ctx.app).post('/api/quotes').send({
    fullName: 'A',
    email: 'not-an-email',
    phone: '123',
    serviceId: 'plumbing',
    location: '',
    message: 'short',
    consent: false,
  })
  assert.equal(invalid.status, 400)
  assert.equal(invalid.body.error.code, 'VALIDATION_ERROR')
  assert.deepEqual(Object.keys(invalid.body.error.fields).sort(), [
    'consent',
    'email',
    'fullName',
    'location',
    'message',
    'phone',
    'serviceId',
  ])
  assert.equal(await Lead.countDocuments(), 0)

  const honeypot = await request(ctx.app)
    .post('/api/quotes')
    .send({ ...validQuote, website: 'https://spam.example' })
  assert.equal(honeypot.status, 201)
  assert.equal(await Lead.countDocuments(), 0)
  assert.equal(await Job.countDocuments(), 0)

  const malformed = await request(ctx.app)
    .post('/api/quotes')
    .set('Content-Type', 'application/json')
    .send('{"fullName":')
  assert.equal(malformed.status, 400)
  assert.equal(malformed.body.error.code, 'INVALID_JSON')

  const notFound = await request(ctx.app).get('/api/does-not-exist')
  assert.equal(notFound.status, 404)
  assert.equal(notFound.body.error.code, 'NOT_FOUND')
})

test('POST /api/quotes is rate limited and CORS blocks unknown origins', async () => {
  const ctx = createTestContext({ quoteLimiter: createQuoteLimiter({ limit: 2, windowMs: 60_000 }) })
  const first = await request(ctx.app).post('/api/quotes').send(validQuote)
  const second = await request(ctx.app).post('/api/quotes').send({ ...validQuote, email: 'second@example.com' })
  const third = await request(ctx.app).post('/api/quotes').send({ ...validQuote, email: 'third@example.com' })
  assert.equal(first.status, 201)
  assert.equal(second.status, 201)
  assert.equal(third.status, 429)
  assert.equal(third.body.error.code, 'RATE_LIMITED')
  assert.equal(await Lead.countDocuments(), 2)

  const allowed = await request(ctx.app).get('/api/health').set('Origin', 'http://localhost:5180')
  assert.equal(allowed.status, 200)
  assert.equal(allowed.headers['access-control-allow-origin'], 'http://localhost:5180')
  const blocked = await request(ctx.app).get('/api/health').set('Origin', 'https://evil.example')
  assert.equal(blocked.status, 403)
  assert.equal(blocked.body.error.code, 'CORS_NOT_ALLOWED')
})

test('staff login, session check, CSRF enforcement, and logout work', async () => {
  const ctx = createTestContext()
  await createTestUser('admin')
  const badLogin = await request(ctx.app)
    .post('/api/admin/auth/login')
    .send({ email: 'admin@mmc.test', password: 'wrong-password-123' })
  assert.equal(badLogin.status, 401)
  assert.equal(badLogin.body.error.code, 'INVALID_CREDENTIALS')

  const agent = request.agent(ctx.app)
  const login = await agent
    .post('/api/admin/auth/login')
    .send({ email: 'ADMIN@mmc.test', password: TEST_PASSWORD })
  assert.equal(login.status, 200)
  assert.equal(login.body.data.user.role, 'admin')
  assert.ok(login.body.data.csrfToken)
  const setCookieHeader = login.headers['set-cookie']
  const setCookieText = Array.isArray(setCookieHeader) ? setCookieHeader.join(';') : String(setCookieHeader ?? '')
  assert.ok(setCookieText.includes('mmc_session='))
  assert.ok(setCookieText.includes('HttpOnly'))

  const me = await agent.get('/api/admin/auth/me')
  assert.equal(me.status, 200)
  assert.equal(me.body.data.user.email, 'admin@mmc.test')

  const noCsrf = await agent.post('/api/admin/auth/logout')
  assert.equal(noCsrf.status, 403)
  assert.equal(noCsrf.body.error.code, 'CSRF_INVALID')

  const logout = await agent.post('/api/admin/auth/logout').set(adminHeaders(login.body.data.csrfToken))
  assert.equal(logout.status, 200)
  assert.equal((await agent.get('/api/admin/auth/me')).status, 401)
})

test('Admin can invite a staff member; invite acceptance activates the account', async () => {
  const ctx = createTestContext()
  const admin = await createTestUser('admin')
  const session = await loginAgent(ctx.app, admin)

  const invite = await session.agent
    .post('/api/admin/users/invite')
    .set(adminHeaders(session.csrf))
    .send({ email: 'newstaff@mmc.test', fullName: 'New Staff', role: 'staff' })
  assert.equal(invite.status, 201)
  assert.ok(invite.body.data.inviteUrl.includes('/accept-invite?token='))

  const inviteUrl = new URL(invite.body.data.inviteUrl)
  const token = inviteUrl.searchParams.get('token')!
  const pending = await request(ctx.app).get('/api/admin/auth/invite').query({ token })
  assert.equal(pending.status, 200)
  assert.equal(pending.body.data.email, 'newstaff@mmc.test')

  const accepted = await request(ctx.app)
    .post('/api/admin/auth/accept-invite')
    .send({ token, fullName: 'New Staff', password: 'New-Staff-Pass-123!' })
  assert.equal(accepted.status, 201)
  assert.equal(accepted.body.data.user.role, 'staff')
  assert.equal((await User.findOne({ email: 'newstaff@mmc.test' }).lean())?.status, 'active')

  const jobs = await Job.find({ type: 'auth.invite' }).lean()
  assert.equal(jobs.length, 1)
  assert.equal(await InviteJobProcessed(ctx, jobs[0]), true)
})

async function InviteJobProcessed(ctx: any, _job: any) {
  await processAvailableJobs({ mailService: ctx.mail as any, workerId: 'test-worker' })
  return ctx.mail.sent.some((entry: any) => entry.type === 'invite' && entry.input.to === 'newstaff@mmc.test')
}

test('role permissions scope leads: Staff sees assigned, Viewer is read-only, Manager assigns and converts', async () => {
  const ctx = createTestContext()
  const admin = await createTestUser('admin')
  const manager = await createTestUser('manager')
  const staff = await createTestUser('staff')
  const viewer = await createTestUser('viewer')

  const adminSession = await loginAgent(ctx.app, admin)
  const managerSession = await loginAgent(ctx.app, manager)
  const staffSession = await loginAgent(ctx.app, staff)
  const viewerSession = await loginAgent(ctx.app, viewer)

  const assigned = await adminSession.agent
    .post('/api/admin/leads')
    .set(adminHeaders(adminSession.csrf))
    .send({ ...validQuote, assigneeId: staff.id, source: 'referral' })
  assert.equal(assigned.status, 201)
  const unassigned = await adminSession.agent
    .post('/api/admin/leads')
    .set(adminHeaders(adminSession.csrf))
    .send({ ...validQuote, email: 'other@example.com', phone: '0917 000 0000' })
  assert.equal(unassigned.status, 201)

  const staffList = await staffSession.agent.get('/api/admin/leads')
  assert.equal(staffList.status, 200)
  assert.equal(staffList.body.data.items.length, 1)
  assert.equal(staffList.body.data.items[0].id, assigned.body.data.id)
  assert.equal(staffList.body.data.items[0].estimatedValueCentavos, null)

  const staffForbidden = await staffSession.agent
    .patch(`/api/admin/leads/${unassigned.body.data.id}`)
    .set(adminHeaders(staffSession.csrf))
    .send({ status: 'contacted' })
  assert.equal(staffForbidden.status, 404)

  const viewerEdit = await viewerSession.agent
    .patch(`/api/admin/leads/${assigned.body.data.id}`)
    .set(adminHeaders(viewerSession.csrf))
    .send({ status: 'contacted' })
  assert.equal(viewerEdit.status, 403)
  const viewerList = await viewerSession.agent.get('/api/admin/leads')
  assert.equal(viewerList.body.data.items.length, 2)

  const reassign = await managerSession.agent
    .patch(`/api/admin/leads/${assigned.body.data.id}`)
    .set(adminHeaders(managerSession.csrf))
    .send({ assigneeId: staff.id, estimatedValueCentavos: 150_000_00 })
  assert.equal(reassign.status, 200)
  assert.equal(reassign.body.data.assigneeName, 'Staff Tester')
  assert.equal(reassign.body.data.estimatedValueCentavos, 15000000)

  const managerFinance = await managerSession.agent.get('/api/admin/leads')
  assert.equal(managerFinance.body.data.items.find((item: any) => item.id === assigned.body.data.id).estimatedValueCentavos, 15000000)
})

test('lead activity and loss workflow updates follow-up fields and history', async () => {
  const ctx = createTestContext()
  const admin = await createTestUser('admin')
  const session = await loginAgent(ctx.app, admin)
  const adminPost = (url: string, body?: any) =>
    session.agent.post(url).set(adminHeaders(session.csrf)).send(body ?? {})

  const created = await adminPost('/api/admin/leads', { ...validQuote, source: 'google' })
  const leadId = created.body.data.id
  const call = await adminPost(`/api/admin/leads/${leadId}/activities`, {
    type: 'call',
    body: 'Discussed scope and site visit availability.',
    outcome: 'Interested',
  })
  assert.equal(call.status, 201)

  let lead = await Lead.findById(leadId).lean()
  assert.equal(lead.status, 'contacted')
  assert.ok(lead.firstContactedAt)
  assert.ok(lead.lastActivityAt)

  const lostWithoutReason = await session.agent
    .patch(`/api/admin/leads/${leadId}`)
    .set(adminHeaders(session.csrf))
    .send({ status: 'lost' })
  assert.equal(lostWithoutReason.status, 400)

  const reasons = await LossReason.find({ isActive: true }).lean()
  const lost = await session.agent
    .patch(`/api/admin/leads/${leadId}`)
    .set(adminHeaders(session.csrf))
    .send({ status: 'lost', lostReasonId: String(reasons[0]._id), lostNote: 'Budget deferred.' })
  assert.equal(lost.status, 200)
  assert.equal(lost.body.data.status, 'lost')
  assert.equal(lost.body.data.lostReasonLabel, reasons[0].label)

  lead = await Lead.findById(leadId).lean()
  assert.ok(lead.lostAt)
  assert.equal(await LeadStatusHistory.countDocuments({ leadId }), 3)
})

test('Manager converts a lead idempotently into one client and project; project workspaces support tasks, milestones, members, and files', async () => {
  const ctx = createTestContext()
  const admin = await createTestUser('admin')
  const staff = await createTestUser('staff')
  const viewer = await createTestUser('viewer')
  const adminSession = await loginAgent(ctx.app, admin)
  const staffSession = await loginAgent(ctx.app, staff)
  const viewerSession = await loginAgent(ctx.app, viewer)

  const created = await adminSession.agent
    .post('/api/admin/leads')
    .set(adminHeaders(adminSession.csrf))
    .send({ ...validQuote, estimatedValueCentavos: 10_000_000 })
  const leadId = created.body.data.id

  const convert = await adminSession.agent
    .post(`/api/admin/leads/${leadId}/convert`)
    .set(adminHeaders(adminSession.csrf))
    .send({ contractValueCentavos: 12_500_000, targetStartDate: '2027-01-15', targetEndDate: '2027-04-30' })
  assert.equal(convert.status, 201)
  assert.equal(convert.body.data.alreadyConverted, false)
  assert.match(convert.body.data.project.code, /^PRJ-\d{4}-001$/)
  assert.equal(await Client.countDocuments(), 1)
  assert.equal(await Project.countDocuments(), 1)

  const again = await adminSession.agent
    .post(`/api/admin/leads/${leadId}/convert`)
    .set(adminHeaders(adminSession.csrf))
    .send({})
  assert.equal(again.status, 200)
  assert.equal(again.body.data.alreadyConverted, true)
  assert.equal(await Client.countDocuments(), 1)
  assert.equal(await Project.countDocuments(), 1)

  const lead = await Lead.findById(leadId).lean()
  assert.equal(lead.status, 'won')
  assert.ok(lead.convertedClientId && lead.convertedProjectId)
  const projectId = convert.body.data.project.id

  const leadDetail = await adminSession.agent.get(`/api/admin/leads/${leadId}`)
  assert.equal(leadDetail.body.data.lead.status, 'won')
  assert.equal(leadDetail.body.data.relatedProject.id, projectId)

  const milestone = await adminSession.agent
    .post(`/api/admin/projects/${projectId}/milestones`)
    .set(adminHeaders(adminSession.csrf))
    .send({ title: 'Site mobilization', dueAt: '2027-01-15T08:00:00.000Z' })
  assert.equal(milestone.status, 201)
  const completedMilestone = await adminSession.agent
    .patch(`/api/admin/projects/${projectId}/milestones/${milestone.body.data.id}`)
    .set(adminHeaders(adminSession.csrf))
    .send({ completed: true })
  assert.equal(completedMilestone.body.data.isCompleted, true)

  const member = await adminSession.agent
    .post(`/api/admin/projects/${projectId}/members`)
    .set(adminHeaders(adminSession.csrf))
    .send({ userId: staff.id })
  assert.equal(member.status, 201)

  const staffProject = await staffSession.agent.get(`/api/admin/projects/${projectId}`)
  assert.equal(staffProject.status, 200)
  assert.equal(staffProject.body.data.project.contractValueCentavos, null)
  assert.equal(staffProject.body.data.milestones.length, 1)

  const task = await adminSession.agent
    .post('/api/admin/tasks')
    .set(adminHeaders(adminSession.csrf))
    .send({
      title: 'Confirm site access',
      projectId,
      assigneeId: staff.id,
      dueAt: '2026-12-01T08:00:00.000Z',
      priority: 'high',
    })
  assert.equal(task.status, 201)
  const staffTasks = await staffSession.agent.get('/api/admin/tasks')
  assert.equal(staffTasks.status, 200)
  assert.equal(staffTasks.body.data.items.length, 1)
  assert.equal(staffTasks.body.data.items[0].isOverdue, true)

  const done = await staffSession.agent
    .patch(`/api/admin/tasks/${task.body.data.id}`)
    .set(adminHeaders(staffSession.csrf))
    .send({ status: 'done' })
  assert.equal(done.status, 200)
  assert.ok(done.body.data.completedAt)

  const upload = await adminSession.agent
    .post('/api/admin/files')
    .set(adminHeaders(adminSession.csrf))
    .field('entityType', 'project')
    .field('entityId', projectId)
    .attach('file', Buffer.from('site notes'), { filename: 'site-notes.txt', contentType: 'text/plain' })
  assert.equal(upload.status, 201)
  const download = await adminSession.agent.get(`/api/admin/files/${upload.body.data.id}/content`)
  assert.equal(download.status, 200)
  assert.equal(download.headers['content-disposition'].includes('site-notes.txt'), true)
  assert.equal(download.text, 'site notes')

  const viewerUpload = await viewerSession.agent
    .post('/api/admin/files')
    .set(adminHeaders(viewerSession.csrf))
    .field('entityType', 'project')
    .field('entityId', projectId)
    .attach('file', Buffer.from('blocked'), { filename: 'blocked.txt', contentType: 'text/plain' })
  assert.equal(viewerUpload.status, 403)

  const activity = await staffSession.agent
    .post(`/api/admin/projects/${projectId}/activities`)
    .set(adminHeaders(staffSession.csrf))
    .send({ type: 'note', body: 'Mobilization checklist reviewed.' })
  assert.equal(activity.status, 201)
  const project = await Project.findById(projectId).lean()
  assert.ok(project.progressUpdatedAt)
})

test('reports return KPIs, charts, insights, financial masking, and role-aware CSV exports', async () => {
  const ctx = createTestContext()
  const admin = await createTestUser('admin')
  const staff = await createTestUser('staff')
  const viewer = await createTestUser('viewer')
  const adminSession = await loginAgent(ctx.app, admin)
  const staffSession = await loginAgent(ctx.app, staff)
  const viewerSession = await loginAgent(ctx.app, viewer)

  const first = await adminSession.agent
    .post('/api/admin/leads')
    .set(adminHeaders(adminSession.csrf))
    .send({ ...validQuote, assigneeId: staff.id, estimatedValueCentavos: 5_000_000, source: 'referral' })
  await adminSession.agent
    .post(`/api/admin/leads/${first.body.data.id}/activities`)
    .set(adminHeaders(adminSession.csrf))
    .send({ type: 'call', body: 'First call completed.' })
  await adminSession.agent
    .post('/api/admin/leads')
    .set(adminHeaders(adminSession.csrf))
    .send({ ...validQuote, email: 'second@example.com', phone: '0917 111 2222', source: 'google' })
  const third = await adminSession.agent
    .post('/api/admin/leads')
    .set(adminHeaders(adminSession.csrf))
    .send({ ...validQuote, email: 'third@example.com', phone: '0917 333 4444', source: 'referral' })
  await adminSession.agent
    .post(`/api/admin/leads/${third.body.data.id}/convert`)
    .set(adminHeaders(adminSession.csrf))
    .send({ contractValueCentavos: 8_000_000 })
  await adminSession.agent
    .post('/api/admin/tasks')
    .set(adminHeaders(adminSession.csrf))
    .send({ title: 'Overdue follow-up', assigneeId: admin.id, dueAt: '2026-01-01T00:00:00.000Z' })

  const adminReport = await adminSession.agent.get('/api/admin/reports/overview')
  assert.equal(adminReport.status, 200)
  assert.equal(adminReport.body.data.meta.canViewFinancials, true)
  assert.equal(adminReport.body.data.kpis.newLeads, 3)
  assert.equal(adminReport.body.data.kpis.uncontactedLeads, 1)
  assert.equal(adminReport.body.data.kpis.pipelineCount, 2)
  assert.equal(adminReport.body.data.kpis.pipelineValueCentavos, 5000000)
  assert.equal(adminReport.body.data.kpis.wonCount, 1)
  assert.equal(adminReport.body.data.kpis.wonValueCentavos, 8000000)
  assert.equal(adminReport.body.data.kpis.winRate, 100)
  assert.equal(adminReport.body.data.kpis.activeProjects, 1)
  assert.equal(adminReport.body.data.kpis.overdueTasks, 1)
  assert.equal(adminReport.body.data.serviceDemand.length >= 1, true)
  assert.equal(adminReport.body.data.trend.points.length >= 1, true)
  assert.ok(adminReport.body.data.insights.some((insight: any) => insight.id === 'uncontacted-leads'))
  assert.ok(adminReport.body.data.projectHealth.length === 1)

  const staffReport = await staffSession.agent.get('/api/admin/reports/overview')
  assert.equal(staffReport.status, 200)
  assert.equal(staffReport.body.data.meta.canViewFinancials, false)
  assert.equal(staffReport.body.data.kpis.newLeads, 1)
  assert.equal(staffReport.body.data.kpis.pipelineValueCentavos, null)
  assert.equal(staffReport.body.data.kpis.wonValueCentavos, null)

  const adminCsv = await adminSession.agent.get('/api/admin/reports/leads.csv')
  assert.equal(adminCsv.status, 200)
  assert.match(adminCsv.headers['content-type'], /text\/csv/)
  assert.match(adminCsv.text, /Reference,Created at/)
  assert.match(adminCsv.text, /Maria Santos/)
  const staffCsv = await staffSession.agent.get('/api/admin/reports/leads.csv')
  assert.equal(staffCsv.status, 403)
  const viewerCsv = await viewerSession.agent.get('/api/admin/reports/projects.csv')
  assert.equal(viewerCsv.status, 200)
  assert.match(viewerCsv.text, /Project code,Title,Client/)
})

test('settings and loss reasons are managed by Admin, targets drive project risk settings', async () => {
  const ctx = createTestContext()
  const admin = await createTestUser('admin')
  const manager = await createTestUser('manager')
  const adminSession = await loginAgent(ctx.app, admin)
  const managerSession = await loginAgent(ctx.app, manager)

  const settings = await adminSession.agent.get('/api/admin/settings')
  assert.equal(settings.status, 200)
  assert.equal(settings.body.data.canManage, true)
  assert.equal(settings.body.data.services.length, 6)

  const patched = await adminSession.agent
    .patch('/api/admin/settings')
    .set(adminHeaders(adminSession.csrf))
    .send({ targets: { firstResponseMinutes: 60, staleLeadDays: 3, projectUpdateStaleDays: 5 } })
  assert.equal(patched.status, 200)
  assert.equal(patched.body.data.targets.firstResponseMinutes, 60)

  const managerPatch = await managerSession.agent
    .patch('/api/admin/settings')
    .set(adminHeaders(managerSession.csrf))
    .send({ targets: { staleLeadDays: 9 } })
  assert.equal(managerPatch.status, 403)

  const newReason = await adminSession.agent
    .post('/api/admin/loss-reasons')
    .set(adminHeaders(adminSession.csrf))
    .send({ label: 'Permit delay' })
  assert.equal(newReason.status, 201)
  const reasons = await adminSession.agent.get('/api/admin/loss-reasons?includeInactive=1')
  assert.ok(reasons.body.data.some((reason: any) => reason.label === 'Permit delay'))

  const roles = await adminSession.agent
    .patch(`/api/admin/users/${manager.id}`)
    .set(adminHeaders(adminSession.csrf))
    .send({ role: 'viewer' })
  assert.equal(roles.status, 200)
  assert.equal(roles.body.data.role, 'viewer')

  const audit = await adminSession.agent.get('/api/admin/audit-logs')
  assert.equal(audit.status, 200)
  assert.ok(audit.body.data.items.some((log: any) => log.action === 'settings.update' && log.actorRole === 'admin'))
})

test('website analytics accepts consented events and reports visits and button clicks only to non-Staff roles', async () => {
  const ctx = createTestContext()
  const admin = await createTestUser('admin')
  const staff = await createTestUser('staff')
  const adminSession = await loginAgent(ctx.app, admin)
  const staffSession = await loginAgent(ctx.app, staff)

  const events = [
    {
      name: 'page_view',
      visitorId: 'visitor-alpha-001',
      sessionId: 'session-alpha-001',
      path: '/',
      utmSource: 'facebook',
    },
    {
      name: 'page_view',
      visitorId: 'visitor-beta-002',
      sessionId: 'session-beta-002',
      path: '/',
      referrerHost: 'google.com',
    },
    {
      name: 'cta_click',
      visitorId: 'visitor-alpha-001',
      sessionId: 'session-alpha-001',
      path: '/',
      label: 'hero_request_quote',
    },
    {
      name: 'quote_submit',
      visitorId: 'visitor-alpha-001',
      sessionId: 'session-alpha-001',
      path: '/',
      label: 'fit-out',
    },
    {
      name: 'outbound_click',
      visitorId: 'visitor-alpha-001',
      sessionId: 'session-alpha-001',
      path: '/',
      label: 'footer_facebook',
    },
  ]

  for (const event of events) {
    const response = await request(ctx.app).post('/api/analytics/events').send(event)
    assert.equal(response.status, 202)
    assert.equal(response.body.data.accepted, true)
  }

  const invalid = await request(ctx.app).post('/api/analytics/events').send({
    name: 'page_view',
    visitorId: 'short',
    sessionId: 'session-alpha-001',
    path: '/',
  })
  assert.equal(invalid.status, 400)
  assert.equal(invalid.body.error.code, 'VALIDATION_ERROR')

  const adminReport = await adminSession.agent.get('/api/admin/reports/overview')
  assert.equal(adminReport.status, 200)
  const website = adminReport.body.data.website
  assert.ok(website)
  assert.equal(website.pageViews, 2)
  assert.equal(website.uniqueVisitors, 2)
  assert.equal(website.sessions, 2)
  assert.equal(website.ctaClicks, 1)
  assert.equal(website.quoteSubmits, 1)
  assert.equal(website.topCtas[0].label, 'hero_request_quote')
  assert.equal(website.topPages[0].path, '/')
  assert.ok(website.sources.some((source: any) => source.source === 'facebook' && source.count === 1))
  assert.ok(website.trend.points.length >= 1)

  const staffReport = await staffSession.agent.get('/api/admin/reports/overview')
  assert.equal(staffReport.status, 200)
  assert.equal(staffReport.body.data.website, null)
})

test('a credit check: passwords are hashed with bcrypt and login audit contains no secrets', async () => {
  const ctx = createTestContext()
  const admin = await createTestUser('admin')
  await loginAgent(ctx.app, admin)
  const stored = await User.findOne({ emailNormalized: admin.email }).select('+passwordHash').lean()
  assert.ok(stored)
  assert.notEqual(stored.passwordHash, TEST_PASSWORD)
  assert.match(stored.passwordHash, /^\$2[aby]\$\d{2}\$/)
  const { AuditLog } = await import('../src/db/models')
  const logs = await AuditLog.find({}).lean()
  assert.equal(JSON.stringify(logs).includes(TEST_PASSWORD), false)
  assert.equal(JSON.stringify(logs).includes('mmc_session'), false)
})
