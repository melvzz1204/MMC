import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { after, before, beforeEach, test } from 'node:test'
import { WebSocket } from 'ws'
import request from 'supertest'
import { Lead, MobileSession, PushToken } from '../src/db/models'
import { attachRealtimeServer } from '../src/realtime/wsServer'
import {
  createTestContext,
  createTestUser,
  resetDatabase,
  startMemoryDatabase,
  stopMemoryDatabase,
  validQuote,
  type TestUser,
} from './helpers'

process.env.MMC_DISABLE_PUSH = '1'

before(async () => {
  await startMemoryDatabase()
})

after(async () => {
  await stopMemoryDatabase()
})

beforeEach(async () => {
  await resetDatabase()
})

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` })

async function loginMobile(app: any, user: TestUser, platform: 'android' | 'ios' = 'android') {
  const response = await request(app).post('/api/mobile/auth/login').send({
    email: user.email,
    password: user.password,
    platform,
    deviceName: 'Test Phone',
  })
  assert.equal(response.status, 200, JSON.stringify(response.body))
  return response.body.data as {
    user: any
    canViewWebsiteAnalytics: boolean
    accessToken: string
    refreshToken: string
    accessTokenExpiresAt: string
    refreshTokenExpiresAt: string
  }
}

function connectSocket(url: string) {
  return new Promise<{
    ws: WebSocket
    waitFor: (predicate: (message: any) => boolean, timeoutMs?: number) => Promise<any>
  }>((resolve, reject) => {
    const ws = new WebSocket(url)
    const messages: any[] = []
    const waiters: Array<{ predicate: (message: any) => boolean; resolve: (message: any) => void }> = []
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

test('mobile login CORS allows local Expo web origins and Authorization preflight', async () => {
  const ctx = createTestContext()
  const preflight = await request(ctx.app)
    .options('/api/mobile/auth/login')
    .set('Origin', 'http://localhost:8081')
    .set('Access-Control-Request-Method', 'POST')
    .set('Access-Control-Request-Headers', 'content-type, authorization')
  assert.ok([200, 204].includes(preflight.status))
  assert.equal(preflight.headers['access-control-allow-origin'], 'http://localhost:8081')
  assert.match(String(preflight.headers['access-control-allow-headers']), /Authorization/i)

  const login = await request(ctx.app)
    .post('/api/mobile/auth/login')
    .set('Origin', 'http://localhost:8081')
    .send({ email: 'nobody@example.com', password: 'wrong-password' })
  assert.equal(login.status, 401)
  assert.equal(login.headers['access-control-allow-origin'], 'http://localhost:8081')

  const blocked = await request(ctx.app)
    .post('/api/mobile/auth/login')
    .set('Origin', 'https://evil.example')
    .send({ email: 'nobody@example.com', password: 'wrong-password' })
  assert.equal(blocked.status, 403)
  assert.equal(blocked.body.error.code, 'CORS_NOT_ALLOWED')
})

test('mobile login, rotate refresh tokens, bearer /me, and logout revoke access', async () => {
  const ctx = createTestContext()
  const admin = await createTestUser('admin')

  const bad = await request(ctx.app).post('/api/mobile/auth/login').send({
    email: admin.email,
    password: 'wrong-password',
  })
  assert.equal(bad.status, 401)
  assert.equal(bad.body.error.code, 'INVALID_CREDENTIALS')

  const session = await loginMobile(ctx.app, admin)
  assert.equal(session.user.email, admin.email)
  assert.equal(session.canViewWebsiteAnalytics, true)
  assert.equal(typeof session.accessToken, 'string')
  assert.equal(typeof session.refreshToken, 'string')
  assert.equal(await MobileSession.countDocuments({ userId: admin.id }), 1)

  const noAuth = await request(ctx.app).get('/api/mobile/me')
  assert.equal(noAuth.status, 401)

  const me = await request(ctx.app).get('/api/mobile/me').set(bearer(session.accessToken))
  assert.equal(me.status, 200)
  assert.equal(me.body.data.user.id, admin.id)
  assert.equal(me.body.data.canViewWebsiteAnalytics, true)

  const refreshed = await request(ctx.app).post('/api/mobile/auth/refresh').send({
    refreshToken: session.refreshToken,
    platform: 'android',
  })
  assert.equal(refreshed.status, 200)
  assert.notEqual(refreshed.body.data.accessToken, session.accessToken)
  assert.notEqual(refreshed.body.data.refreshToken, session.refreshToken)

  const oldRefresh = await request(ctx.app).post('/api/mobile/auth/refresh').send({
    refreshToken: session.refreshToken,
  })
  assert.equal(oldRefresh.status, 401)
  assert.equal(oldRefresh.body.error.code, 'REFRESH_INVALID')

  const oldAccess = await request(ctx.app).get('/api/mobile/me').set(bearer(session.accessToken))
  assert.equal(oldAccess.status, 401)

  const newMe = await request(ctx.app)
    .get('/api/mobile/me')
    .set(bearer(refreshed.body.data.accessToken))
  assert.equal(newMe.status, 200)

  const logout = await request(ctx.app)
    .post('/api/mobile/auth/logout')
    .set(bearer(refreshed.body.data.accessToken))
    .send({ refreshToken: refreshed.body.data.refreshToken })
  assert.equal(logout.status, 200)
  assert.equal(await MobileSession.countDocuments({ userId: admin.id }), 0)

  const afterLogout = await request(ctx.app)
    .get('/api/mobile/me')
    .set(bearer(refreshed.body.data.accessToken))
  assert.equal(afterLogout.status, 401)
})

test('mobile quote requests, home summary, and role scoping work with bearer auth', async () => {
  const ctx = createTestContext()
  await createTestUser('admin')
  const admin = await createTestUser('admin', 'admin2@mmc.test')
  const staff = await createTestUser('staff')
  const adminSession = await loginMobile(ctx.app, admin)
  const staffSession = await loginMobile(ctx.app, staff)

  // Consented analytics events + public quote.
  for (const body of [
    {
      name: 'page_view',
      visitorId: 'visitor-0001',
      sessionId: 'session-0001',
      path: '/',
    },
    {
      name: 'page_view',
      visitorId: 'visitor-0001',
      sessionId: 'session-0002',
      path: '/',
    },
    {
      name: 'cta_click',
      visitorId: 'visitor-0001',
      sessionId: 'session-0001',
      path: '/',
      label: 'Get a quote',
    },
  ]) {
    const event = await request(ctx.app).post('/api/analytics/events').send(body)
    assert.equal(event.status, 202)
  }

  const quote = await request(ctx.app).post('/api/quotes').send(validQuote)
  assert.equal(quote.status, 201)
  const lead = await Lead.findOne({ publicId: quote.body.data.id }).lean()
  assert.ok(lead)

  const home = await request(ctx.app)
    .get('/api/mobile/home?range=7d')
    .set(bearer(adminSession.accessToken))
  assert.equal(home.status, 200)
  assert.equal(home.body.data.kpis.newLeads, 1)
  assert.equal(home.body.data.kpis.uncontactedLeads, 1)
  assert.equal(home.body.data.website.pageViews, 2)
  assert.equal(home.body.data.website.uniqueVisitors, 1)
  assert.equal(home.body.data.website.sessions, 2)
  assert.equal(home.body.data.website.ctaClicks, 1)
  assert.equal(home.body.data.website.quoteSubmits, 0)
  assert.equal(home.body.data.latestLeads[0].fullName, validQuote.fullName)
  assert.equal(home.body.data.unreadNotifications, 1)

  const analytics = await request(ctx.app)
    .get('/api/mobile/analytics/website?range=7d')
    .set(bearer(adminSession.accessToken))
  assert.equal(analytics.status, 200)
  assert.equal(analytics.body.data.pageViews, 2)
  assert.equal(analytics.body.data.uniqueVisitors, 1)
  assert.equal(analytics.body.data.topPages[0].path, '/')
  assert.equal(analytics.body.data.topCtas[0].label, 'Get a quote')
  assert.equal(analytics.body.data.sources[0].source, 'direct')
  assert.ok(analytics.body.data.trend.points.length >= 1)

  const staffHome = await request(ctx.app)
    .get('/api/mobile/home')
    .set(bearer(staffSession.accessToken))
  assert.equal(staffHome.status, 200)
  assert.equal(staffHome.body.data.website, null)
  assert.equal(staffHome.body.data.kpis.newLeads, 0)
  assert.equal(staffHome.body.data.latestLeads.length, 0)

  const staffAnalytics = await request(ctx.app)
    .get('/api/mobile/analytics/website')
    .set(bearer(staffSession.accessToken))
  assert.equal(staffAnalytics.status, 403)

  // Admin assigns the lead to Staff through the mobile API.
  const assigned = await request(ctx.app)
    .patch(`/api/mobile/leads/${lead._id}`)
    .set(bearer(adminSession.accessToken))
    .send({ assigneeId: staff.id })
  assert.equal(assigned.status, 200)
  assert.equal(assigned.body.data.assigneeId, staff.id)

  // Staff can now view the lead, log an activity, and update status.
  const staffList = await request(ctx.app)
    .get('/api/mobile/leads?limit=20')
    .set(bearer(staffSession.accessToken))
  assert.equal(staffList.status, 200)
  assert.equal(staffList.body.data.items.length, 1)
  assert.equal(staffList.body.data.items[0].id, String(lead._id))

  const detail = await request(ctx.app)
    .get(`/api/mobile/leads/${lead._id}`)
    .set(bearer(staffSession.accessToken))
  assert.equal(detail.status, 200)
  assert.equal(detail.body.data.lead.fullName, validQuote.fullName)

  const activity = await request(ctx.app)
    .post(`/api/mobile/leads/${lead._id}/activities`)
    .set(bearer(staffSession.accessToken))
    .send({ type: 'call', body: 'Called the client to discuss scope.' })
  assert.equal(activity.status, 201)

  const detailAfter = await request(ctx.app)
    .get(`/api/mobile/leads/${lead._id}`)
    .set(bearer(staffSession.accessToken))
  assert.equal(detailAfter.body.data.lead.status, 'contacted')
  assert.equal(detailAfter.body.data.activities.length, 1)

  // Staff cannot reassign; Admin can mark Lost with a loss reason.
  const forbiddenAssign = await request(ctx.app)
    .patch(`/api/mobile/leads/${lead._id}`)
    .set(bearer(staffSession.accessToken))
    .send({ assigneeId: admin.id })
  assert.equal(forbiddenAssign.status, 403)

  const reasons = await request(ctx.app)
    .get('/api/mobile/loss-reasons')
    .set(bearer(adminSession.accessToken))
  assert.equal(reasons.status, 200)
  assert.ok(reasons.body.data.length > 0)

  const lost = await request(ctx.app)
    .patch(`/api/mobile/leads/${lead._id}`)
    .set(bearer(adminSession.accessToken))
    .send({ status: 'lost', lostReasonId: reasons.body.data[0].id })
  assert.equal(lost.status, 200)
  assert.equal(lost.body.data.status, 'lost')

  const options = await request(ctx.app)
    .get('/api/mobile/users/options')
    .set(bearer(adminSession.accessToken))
  assert.equal(options.status, 200)
  assert.ok(options.body.data.some((user: any) => user.id === staff.id))
})

test('mobile push device registration validates tokens and stores per-user devices', async () => {
  const ctx = createTestContext()
  const admin = await createTestUser('admin')
  const session = await loginMobile(ctx.app, admin)

  const invalid = await request(ctx.app)
    .post('/api/mobile/devices')
    .set(bearer(session.accessToken))
    .send({ token: 'not-a-push-token', platform: 'android' })
  assert.equal(invalid.status, 400)
  assert.equal(invalid.body.error.code, 'VALIDATION_ERROR')

  const noDevice = await request(ctx.app)
    .post('/api/mobile/devices/test-push')
    .set(bearer(session.accessToken))
  assert.equal(noDevice.status, 400)
  assert.equal(noDevice.body.error.code, 'NO_DEVICE')

  const token = 'ExponentPushToken[test-device-token-123]'
  const registered = await request(ctx.app)
    .post('/api/mobile/devices')
    .set(bearer(session.accessToken))
    .send({ token, platform: 'android', deviceName: 'Pixel Test', appVersion: '1.0.0' })
  assert.equal(registered.status, 201)
  assert.equal(registered.body.data.platform, 'android')

  const stored = await PushToken.findOne({ token }).lean()
  assert.ok(stored)
  assert.equal(String(stored.userId), admin.id)

  const testPush = await request(ctx.app)
    .post('/api/mobile/devices/test-push')
    .set(bearer(session.accessToken))
  assert.equal(testPush.status, 200)
  assert.equal(testPush.body.data.tokenCount, 1)
  assert.equal(testPush.body.data.skipped, true)
  assert.equal(testPush.body.data.sent, 0)
  assert.deepEqual(testPush.body.data.errors, [])

  const unauthTest = await request(ctx.app).post('/api/mobile/devices/test-push')
  assert.equal(unauthTest.status, 401)

  const removed = await request(ctx.app)
    .delete('/api/mobile/devices')
    .set(bearer(session.accessToken))
    .send({ token })
  assert.equal(removed.status, 200)
  assert.equal(await PushToken.countDocuments({ token }), 0)
})

test('mobile realtime ticket connects WebSocket, receives live notifications, and closes on logout', async () => {
  const ctx = createTestContext()
  await createTestUser('admin')
  const admin = await createTestUser('admin', 'admin2@mmc.test')
  const session = await loginMobile(ctx.app, admin)

  const server = ctx.app.listen(0)
  if (!server.listening) await once(server, 'listening')
  const port = (server.address() as AddressInfo).port
  const realtime = attachRealtimeServer(server, { config: ctx.config })
  let socket: WebSocket | null = null

  try {
    const noTicket = await connectSocket(
      `ws://127.0.0.1:${port}/api/mobile/ws?ticket=invalid-ticket`,
    ).catch((error) => error)
    assert.ok(noTicket instanceof Error)

    const ticketResponse = await request(ctx.app)
      .post('/api/mobile/realtime/ticket')
      .set(bearer(session.accessToken))
    assert.equal(ticketResponse.status, 201)
    const ticket = ticketResponse.body.data.ticket as string

    const client = await connectSocket(
      `ws://127.0.0.1:${port}/api/mobile/ws?ticket=${encodeURIComponent(ticket)}`,
    )
    socket = client.ws
    const connected = await client.waitFor((message) => message.type === 'connected')
    assert.equal(connected.data.unreadCount, 0)

    // Ticket is single-use.
    const reused = await connectSocket(
      `ws://127.0.0.1:${port}/api/mobile/ws?ticket=${encodeURIComponent(ticket)}`,
    ).catch((error) => error)
    assert.ok(reused instanceof Error)

    const quote = await request(ctx.app).post('/api/quotes').send(validQuote)
    assert.equal(quote.status, 201)
    const live = await client.waitFor((message) => message.type === 'notification')
    assert.equal(live.data.notification.type, 'lead.created')
    assert.equal(live.data.notification.importance, 'high')
    assert.match(live.data.notification.title, /Maria Santos/)
    assert.equal(live.data.unreadCount, 1)

    const closed = new Promise<number>((resolve) => {
      client.ws.once('close', (code) => resolve(code))
    })
    const logout = await request(ctx.app)
      .post('/api/mobile/auth/logout')
      .set(bearer(session.accessToken))
      .send({ refreshToken: session.refreshToken })
    assert.equal(logout.status, 200)
    assert.equal(await closed, 4401)
  } finally {
    try {
      socket?.terminate()
    } catch {
      // Already closed.
    }
    realtime.close()
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
})
