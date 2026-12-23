import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { after, before, beforeEach, test } from 'node:test'
import { WebSocket } from 'ws'
import request from 'supertest'
import { Lead, Notification, Task } from '../src/db/models'
import { attachRealtimeServer } from '../src/realtime/wsServer'
import { buildExpoPushMessage } from '../src/services/mobilePush.service'
import {
  createTestContext,
  createTestUser,
  loginAgent,
  resetDatabase,
  startMemoryDatabase,
  stopMemoryDatabase,
  validQuote,
  type TestUser,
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

const csrfHeaders = (csrf: string) => ({ 'x-csrf-token': csrf })

async function loginCookie(app: any, user: TestUser) {
  const response = await request(app)
    .post('/api/admin/auth/login')
    .send({ email: user.email, password: user.password })
  assert.equal(response.status, 200)
  const header = response.headers['set-cookie']
  const cookies = Array.isArray(header) ? header : header ? [header] : []
  const session = cookies.find((value: string) => value.startsWith('mmc_session='))
  assert.ok(session, 'login should set a session cookie')
  return {
    cookie: String(session).split(';')[0],
    csrf: response.body.data.csrfToken as string,
  }
}

function connectSocket(
  url: string,
  options: { cookie?: string; origin?: string } = {},
) {
  return new Promise<{
    ws: WebSocket
    messages: any[]
    waitFor: (predicate: (message: any) => boolean, timeoutMs?: number) => Promise<any>
  }>((resolve, reject) => {
    const headers: Record<string, string> = {}
    if (options.cookie) headers.Cookie = options.cookie
    if (options.origin) headers.Origin = options.origin
    const ws = new WebSocket(url, { headers })
    const messages: any[] = []
    const waiters: Array<{
      predicate: (message: any) => boolean
      resolve: (message: any) => void
    }> = []
    let settled = false
    const timer = setTimeout(() => {
      ws.terminate()
      if (!settled) reject(new Error('WebSocket connection timed out.'))
    }, 3000)

    ws.on('message', (data) => {
      let parsed: any
      try {
        parsed = JSON.parse(String(data))
      } catch {
        return
      }
      messages.push(parsed)
      for (let index = waiters.length - 1; index >= 0; index -= 1) {
        if (waiters[index].predicate(parsed)) {
          const [waiter] = waiters.splice(index, 1)
          waiter.resolve(parsed)
        }
      }
    })

    ws.on('open', () => {
      clearTimeout(timer)
      settled = true
      resolve({
        ws,
        messages,
        waitFor(predicate, timeoutMs = 3000) {
          const existing = messages.find(predicate)
          if (existing) return Promise.resolve(existing)
          return new Promise((resolveMessage, rejectMessage) => {
            const waiter = {
              predicate,
              resolve: (message: any) => {
                clearTimeout(waiterTimer)
                resolveMessage(message)
              },
            }
            const waiterTimer = setTimeout(() => {
              const index = waiters.indexOf(waiter)
              if (index >= 0) waiters.splice(index, 1)
              rejectMessage(new Error('Timed out waiting for a WebSocket message.'))
            }, timeoutMs)
            waiters.push(waiter)
          })
        },
      })
    })

    ws.on('error', (error) => {
      clearTimeout(timer)
      if (!settled) {
        settled = true
        reject(error)
      }
    })
  })
}

test('public quote creates live notifications for Admin, Manager, and Viewer but not Staff', async () => {
  const admin = await createTestUser('admin')
  const manager = await createTestUser('manager')
  const viewer = await createTestUser('viewer')
  const staff = await createTestUser('staff')
  const ctx = createTestContext()

  const response = await request(ctx.app).post('/api/quotes').send(validQuote)
  assert.equal(response.status, 201)

  const lead = await Lead.findOne({ publicId: response.body.data.id }).lean()
  assert.ok(lead)
  const notifications = await Notification.find({ type: 'lead.created' }).lean()
  assert.equal(notifications.length, 3)

  const recipients = new Set(notifications.map((item: any) => String(item.userId)))
  assert.ok(recipients.has(admin.id))
  assert.ok(recipients.has(manager.id))
  assert.ok(recipients.has(viewer.id))
  assert.ok(!recipients.has(staff.id))
  for (const item of notifications) {
    assert.match(item.title, /New quote request from Maria Santos/)
    assert.equal(item.link, `/admin/leads/${lead._id}`)
    assert.equal(item.importance, 'high')
    assert.equal(item.entityType, 'lead')
    assert.equal(item.entityId, String(lead._id))
    assert.equal(item.readAt, null)
  }
})

test('notification REST endpoints list, mark read, mark all read, delete, and enforce ownership', async () => {
  const ctx = createTestContext()
  await createTestUser('admin')
  const admin = await createTestUser('admin', 'admin2@mmc.test')
  await createTestUser('manager')
  await createTestUser('viewer')

  const unauthenticated = await request(ctx.app).get('/api/admin/notifications')
  assert.equal(unauthenticated.status, 401)

  // Two quotes -> two notifications for the admin account.
  await request(ctx.app).post('/api/quotes').send(validQuote)
  await request(ctx.app).post('/api/quotes').send({ ...validQuote, email: 'second@example.com' })

  const adminLogin = await loginAgent(ctx.app, admin)
  let list = await adminLogin.agent.get('/api/admin/notifications?limit=50')
  assert.equal(list.status, 200)
  assert.equal(list.body.data.unreadCount, 2)
  assert.equal(list.body.data.items.length, 2)
  const firstId = list.body.data.items[0].id

  // CSRF is required for mutations.
  const missingCsrf = await adminLogin.agent.patch(`/api/admin/notifications/${firstId}/read`)
  assert.equal(missingCsrf.status, 403)
  assert.equal(missingCsrf.body.error.code, 'CSRF_INVALID')

  const readOne = await adminLogin.agent
    .patch(`/api/admin/notifications/${firstId}/read`)
    .set(csrfHeaders(adminLogin.csrf))
  assert.equal(readOne.status, 200)
  assert.equal(readOne.body.data.unreadCount, 1)
  assert.ok(readOne.body.data.notification.readAt)

  // Another user cannot read or delete this notification.
  const manager = await createTestUser('manager', 'manager2@mmc.test')
  const managerLogin = await loginAgent(ctx.app, manager)
  const foreignRead = await managerLogin.agent
    .patch(`/api/admin/notifications/${firstId}/read`)
    .set(csrfHeaders(managerLogin.csrf))
  assert.equal(foreignRead.status, 404)
  const foreignDelete = await managerLogin.agent
    .delete(`/api/admin/notifications/${firstId}`)
    .set(csrfHeaders(managerLogin.csrf))
  assert.equal(foreignDelete.status, 404)

  const readAll = await adminLogin.agent
    .post('/api/admin/notifications/read-all')
    .set(csrfHeaders(adminLogin.csrf))
  assert.equal(readAll.status, 200)
  assert.equal(readAll.body.data.unreadCount, 0)
  assert.equal(await Notification.countDocuments({ userId: admin.id, readAt: null }), 0)

  // New quote then delete its notification.
  await request(ctx.app).post('/api/quotes').send({ ...validQuote, email: 'third@example.com' })
  list = await adminLogin.agent.get('/api/admin/notifications?unread=1&limit=50')
  assert.equal(list.status, 200)
  assert.equal(list.body.data.items.length, 1)
  assert.equal(list.body.data.unreadCount, 1)
  const unreadId = list.body.data.items[0].id

  const removed = await adminLogin.agent
    .delete(`/api/admin/notifications/${unreadId}`)
    .set(csrfHeaders(adminLogin.csrf))
  assert.equal(removed.status, 200)
  assert.equal(removed.body.data.unreadCount, 0)
  assert.equal(await Notification.countDocuments({ _id: unreadId }), 0)
})

test('task and lead assignments notify the assignee and not the actor', async () => {
  const ctx = createTestContext()
  await createTestUser('admin')
  const admin = await createTestUser('admin', 'admin2@mmc.test')
  const staff = await createTestUser('staff')
  const adminLogin = await loginAgent(ctx.app, admin)

  const taskResponse = await adminLogin.agent
    .post('/api/admin/tasks')
    .set(csrfHeaders(adminLogin.csrf))
    .send({ title: 'Site inspection', assigneeId: staff.id })
  assert.equal(taskResponse.status, 201)
  const task = await Task.findById(taskResponse.body.data.id).lean()
  assert.ok(task)

  const leadResponse = await adminLogin.agent
    .post('/api/admin/leads')
    .set(csrfHeaders(adminLogin.csrf))
    .send({
      fullName: 'Pedro Reyes',
      email: 'pedro@example.com',
      phone: '09171234567',
      serviceId: 'renovation',
      location: 'Makati City',
      message: 'Kitchen and bathroom renovation.',
      assigneeId: staff.id,
    })
  assert.equal(leadResponse.status, 201)
  const lead = await Lead.findById(leadResponse.body.data.id).lean()
  assert.ok(lead)

  const staffNotifications = await Notification.find({ userId: staff.id }).sort({ createdAt: 1 }).lean()
  assert.equal(staffNotifications.length, 2)
  assert.equal(staffNotifications[0].type, 'task.assigned')
  assert.match(staffNotifications[0].title, /Site inspection/)
  assert.equal(staffNotifications[0].importance, 'high')
  assert.equal(staffNotifications[0].actorName, 'Admin Tester')
  assert.equal(staffNotifications[1].type, 'lead.assigned')
  assert.match(staffNotifications[1].title, /Pedro Reyes/)
  assert.equal(staffNotifications[1].importance, 'high')
  assert.equal(staffNotifications[1].link, `/admin/leads/${lead._id}`)

  assert.equal(await Notification.countDocuments({ userId: admin.id }), 0)

  const staffLogin = await loginAgent(ctx.app, staff)
  const list = await staffLogin.agent.get('/api/admin/notifications')
  assert.equal(list.status, 200)
  assert.equal(list.body.data.unreadCount, 2)
  assert.equal(list.body.data.items.length, 2)
  assert.equal(list.body.data.items[0].importance, 'high')

  // Reassigning the task notifies the new assignee.
  const secondStaff = await createTestUser('staff', 'staff2@mmc.test')
  const reassign = await adminLogin.agent
    .patch(`/api/admin/tasks/${task._id}`)
    .set(csrfHeaders(adminLogin.csrf))
    .send({ assigneeId: secondStaff.id })
  assert.equal(reassign.status, 200)
  const secondStaffNotifications = await Notification.find({ userId: secondStaff.id }).lean()
  assert.equal(secondStaffNotifications.length, 1)
  assert.equal(secondStaffNotifications[0].type, 'task.assigned')
  assert.equal(secondStaffNotifications[0].importance, 'high')
})

test('Expo push messages use the important channel for high-importance notifications', () => {
  const important = buildExpoPushMessage('ExponentPushToken[test-device]', {
    title: 'New quote request from Maria Santos',
    body: 'Roofing · Makati City',
    importance: 'high',
    data: { importance: 'high', link: '/admin/leads/abc' },
  })
  assert.equal(important.channelId, 'quote-alerts')
  assert.equal(important.priority, 'high')
  assert.equal(important.subtitle, 'Important alert')
  assert.equal(important.data.importance, 'high')

  const normal = buildExpoPushMessage('ExponentPushToken[test-device]', {
    title: 'Project moved to In progress',
    body: 'Kitchen renovation',
    data: { importance: 'normal' },
  })
  assert.equal(normal.channelId, 'default')
  assert.equal(normal.subtitle, undefined)
})

test('WebSocket rejects unauthenticated clients and streams notifications live', async () => {
  const ctx = createTestContext()
  await createTestUser('admin')
  const admin = await createTestUser('admin', 'admin2@mmc.test')
  const { cookie, csrf } = await loginCookie(ctx.app, admin)

  const server = ctx.app.listen(0)
  if (!server.listening) await once(server, 'listening')
  const port = (server.address() as AddressInfo).port
  const realtime = attachRealtimeServer(server, { config: ctx.config })
  const sockets: WebSocket[] = []

  try {
    const url = `ws://127.0.0.1:${port}/api/admin/ws`

    await assert.rejects(
      () => connectSocket(url, { origin: 'http://localhost:5180' }),
      /401|Unexpected server response/,
    )
    await assert.rejects(
      () => connectSocket(url, { cookie, origin: 'http://evil.example' }),
      /403|Unexpected server response/,
    )

    const client = await connectSocket(url, {
      cookie,
      origin: 'http://localhost:5180',
    })
    sockets.push(client.ws)

    const connected = await client.waitFor((message) => message.type === 'connected')
    assert.equal(connected.data.unreadCount, 0)

    const quote = await request(ctx.app).post('/api/quotes').send(validQuote)
    assert.equal(quote.status, 201)

    const live = await client.waitFor((message) => message.type === 'notification')
    assert.equal(live.data.unreadCount, 1)
    assert.equal(live.data.notification.type, 'lead.created')
    assert.match(live.data.notification.title, /Maria Santos/)
    assert.match(live.data.notification.link, /^\/admin\/leads\/[a-f0-9]{24}$/)

    const readResponse = await request(ctx.app)
      .patch(`/api/admin/notifications/${live.data.notification.id}/read`)
      .set('Cookie', cookie)
      .set(csrfHeaders(csrf))
    assert.equal(readResponse.status, 200)
    const readMessage = await client.waitFor((message) => message.type === 'notification_read')
    assert.equal(readMessage.data.unreadCount, 0)
    assert.equal(readMessage.data.id, live.data.notification.id)

    const closed = new Promise<number>((resolve) => {
      client.ws.once('close', (code) => resolve(code))
    })
    const logout = await request(ctx.app)
      .post('/api/admin/auth/logout')
      .set('Cookie', cookie)
      .set(csrfHeaders(csrf))
    assert.equal(logout.status, 200)
    assert.equal(await closed, 4401)

    const staleReconnect = await connectSocket(url, {
      cookie,
      origin: 'http://localhost:5180',
    }).catch((error) => error)
    assert.ok(staleReconnect instanceof Error)
  } finally {
    for (const socket of sockets) {
      try {
        socket.terminate()
      } catch {
        // Already closed.
      }
    }
    realtime.close()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
})
