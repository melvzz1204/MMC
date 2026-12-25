import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import request from 'supertest'
import { AdMedia, AdPost, Notification, SocialConnection } from '../src/db/models'
import { processAvailableJobs } from '../src/jobs/processor'
import {
  createTestContext,
  createTestUser,
  resetDatabase,
  startMemoryDatabase,
  stopMemoryDatabase,
  type TestUser,
} from './helpers'

process.env.MMC_DISABLE_PUSH = '1'

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` })

async function loginMobile(app: any, user: TestUser) {
  const response = await request(app).post('/api/mobile/auth/login').send({
    email: user.email,
    password: user.password,
    platform: 'android',
    deviceName: 'Ads Test Phone',
  })
  assert.equal(response.status, 200, JSON.stringify(response.body))
  return response.body.data.accessToken as string
}

function jsonResponse(body: any, status = 200, headers: Record<string, string> = {}) {
  const text = body === null ? '' : JSON.stringify(body)
  return new Response(text, {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

before(async () => {
  await startMemoryDatabase()
})

after(async () => {
  await stopMemoryDatabase()
})

beforeEach(async () => {
  await resetDatabase()
})

test('ads upload validates permission, stores media, and serves signed local media URLs', async () => {
  const ctx = createTestContext()
  const staff = await createTestUser('staff', 'ads-staff@mmc.test')
  const admin = await createTestUser('admin', 'ads-admin@mmc.test')
  const staffToken = await loginMobile(ctx.app, staff)
  const adminToken = await loginMobile(ctx.app, admin)

  const denied = await request(ctx.app)
    .post('/api/mobile/ads/media')
    .set(bearer(staffToken))
    .attach('file', PNG, { filename: 'photo.png', contentType: 'image/png' })
  assert.equal(denied.status, 403)

  const invalid = await request(ctx.app)
    .post('/api/mobile/ads/media')
    .set(bearer(adminToken))
    .attach('file', Buffer.from('not a real image'), {
      filename: 'bad.txt',
      contentType: 'text/plain',
    })
  assert.equal(invalid.status, 400)

  const uploaded = await request(ctx.app)
    .post('/api/mobile/ads/media')
    .set(bearer(adminToken))
    .attach('file', PNG, { filename: 'photo.png', contentType: 'image/png' })
  assert.equal(uploaded.status, 201, JSON.stringify(uploaded.body))
  assert.equal(uploaded.body.data.kind, 'image')
  assert.equal(uploaded.body.data.mimeType, 'image/png')
  assert.ok(uploaded.body.data.previewUrl.includes('/api/mobile/ads/media-public?'))

  const previewPath = new URL(uploaded.body.data.previewUrl).pathname + new URL(uploaded.body.data.previewUrl).search
  const preview = await request(ctx.app).get(previewPath)
  assert.equal(preview.status, 200)
  assert.equal(preview.headers['content-type'], 'image/png')

  const connections = await request(ctx.app)
    .get('/api/mobile/ads/connections')
    .set(bearer(adminToken))
  assert.equal(connections.status, 200)
  assert.equal(connections.body.data.platforms.length, 4)
  assert.equal(connections.body.data.platforms[0].configured, false)

  const notConfigured = await request(ctx.app)
    .post('/api/mobile/ads/connections/facebook/start')
    .set(bearer(adminToken))
    .send({})
  assert.equal(notConfigured.status, 503)
})

test('ads OAuth connects Meta accounts and publishes image posts to Facebook and Instagram', async () => {
  const ctx = createTestContext()
  ctx.config.ads.meta.appId = 'meta-app-id'
  ctx.config.ads.meta.appSecret = 'meta-app-secret'
  const admin = await createTestUser('admin', 'ads-meta@mmc.test')
  const token = await loginMobile(ctx.app, admin)

  const originalFetch = globalThis.fetch
  globalThis.fetch = (async (url: any) => {
    const target = String(url)
    if (target.includes('/oauth/access_token')) {
      if (target.includes('fb_exchange_token')) {
        return jsonResponse({ access_token: 'long-user-token' })
      }
      return jsonResponse({ access_token: 'short-user-token' })
    }
    if (target.includes('/me/accounts')) {
      return jsonResponse({
        data: [
          {
            id: 'page-1',
            name: 'MMC Facebook Page',
            access_token: 'page-token-1',
            instagram_business_account: { id: 'ig-1', username: 'mmcconstruct' },
          },
        ],
      })
    }
    if (target.includes('/page-1/photos')) {
      return jsonResponse({ id: 'photo-1', post_id: 'fb-post-1' })
    }
    if (target.includes('/ig-1/media_publish')) {
      return jsonResponse({ id: 'ig-post-1' })
    }
    if (target.includes('/ig-1/media')) {
      return jsonResponse({ id: 'ig-container-1' })
    }
    if (target.includes('/ig-container-1')) {
      return jsonResponse({ status_code: 'FINISHED', status: 'ready' })
    }
    if (target.includes('/v2/user/info')) {
      return jsonResponse({})
    }
    return jsonResponse({}, 404)
  }) as any

  try {
    const started = await request(ctx.app)
      .post('/api/mobile/ads/connections/facebook/start')
      .set(bearer(token))
      .send({})
    assert.equal(started.status, 200, JSON.stringify(started.body))
    const authUrl = new URL(started.body.data.authUrl)
    assert.ok(authUrl.href.includes('facebook.com'))
    const state = authUrl.searchParams.get('state')
    assert.ok(state)

    const callback = await request(ctx.app)
      .get(`/api/mobile/ads/oauth/meta/callback?code=meta-code&state=${encodeURIComponent(state!)}`)
    assert.equal(callback.status, 302)
    assert.ok(String(callback.headers.location).startsWith('mmcops://ads/connected?status=success'))

    const stored = await SocialConnection.find({}).lean()
    assert.equal(stored.length, 2)
    assert.ok(stored.every((connection: any) => !connection.accessTokenEnc.includes('page-token-1')))
    const facebook = stored.find((connection: any) => connection.platform === 'facebook')
    const instagram = stored.find((connection: any) => connection.platform === 'instagram')
    assert.ok(facebook && instagram)

    const uploaded = await request(ctx.app)
      .post('/api/mobile/ads/media')
      .set(bearer(token))
      .attach('file', PNG, { filename: 'promo.png', contentType: 'image/png' })
    assert.equal(uploaded.status, 201)
    const mediaId = uploaded.body.data.id

    const created = await request(ctx.app)
      .post('/api/mobile/ads/posts')
      .set(bearer(token))
      .send({
        mediaId,
        caption: 'Roofing and renovation estimates available now.',
        targets: [
          { platform: 'facebook', connectionId: String(facebook._id) },
          { platform: 'instagram', connectionId: String(instagram._id) },
        ],
      })
    assert.equal(created.status, 201, JSON.stringify(created.body))
    assert.equal(created.body.data.status, 'publishing')
    assert.equal(created.body.data.targets.length, 2)

    const postId = created.body.data.id
    await processAvailableJobs({ mailService: ctx.mail as any, config: ctx.config })

    const post = await AdPost.findById(postId).lean()
    assert.equal(post.status, 'published')
    assert.deepEqual(
      post.targets.map((target: any) => target.platformPostId).sort(),
      ['fb-post-1', 'ig-post-1'],
    )

    const notifications = await Notification.find({ userId: admin.id }).lean()
    assert.ok(notifications.some((item: any) => item.type === 'ads.published'))
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('failed ad publish can be retried without duplicating published targets', async () => {
  const ctx = createTestContext()
  ctx.config.ads.meta.appId = 'meta-app-id'
  ctx.config.ads.meta.appSecret = 'meta-app-secret'
  const admin = await createTestUser('admin', 'ads-retry@mmc.test')
  const token = await loginMobile(ctx.app, admin)
  const uploaded = await request(ctx.app)
    .post('/api/mobile/ads/media')
    .set(bearer(token))
    .attach('file', PNG, { filename: 'retry.png', contentType: 'image/png' })
  assert.equal(uploaded.status, 201)
  const media = await AdMedia.findById(uploaded.body.data.id).lean()
  assert.ok(media)

  const { encryptAdsToken } = await import('../src/modules/ads/tokenCrypto')
  const connection = await SocialConnection.create({
    platform: 'facebook',
    accountId: 'page-2',
    accountName: 'Retry Page',
    accessTokenEnc: encryptAdsToken(ctx.config, 'page-token-2'),
    status: 'connected',
    metadata: { pageId: 'page-2' },
  })

  const originalFetch = globalThis.fetch
  let shouldFail = true
  let publishCalls = 0
  globalThis.fetch = (async (url: any) => {
    if (String(url).includes('/page-2/photos')) {
      publishCalls += 1
      if (shouldFail) return jsonResponse({ error: { message: 'Temporary Facebook error' } }, 500)
      return jsonResponse({ post_id: 'fb-retry-post' })
    }
    return jsonResponse({}, 404)
  }) as any

  try {
    const created = await request(ctx.app)
      .post('/api/mobile/ads/posts')
      .set(bearer(token))
      .send({
        mediaId: String(media._id),
        caption: 'Retry caption',
        targets: [{ platform: 'facebook', connectionId: String(connection._id) }],
      })
    assert.equal(created.status, 201, JSON.stringify(created.body))
    const postId = created.body.data.id
    await processAvailableJobs({ mailService: ctx.mail as any, config: ctx.config })
    const failedPost = await AdPost.findById(postId).lean()
    assert.equal(failedPost.status, 'failed')
    assert.equal(failedPost.targets[0].status, 'failed')
    assert.equal(failedPost.targets[0].errorMessage, 'Temporary Facebook error')

    shouldFail = false
    const retried = await request(ctx.app)
      .post(`/api/mobile/ads/posts/${postId}/retry`)
      .set(bearer(token))
      .send({})
    assert.equal(retried.status, 200, JSON.stringify(retried.body))
    assert.equal(retried.body.data.status, 'publishing')

    await processAvailableJobs({ mailService: ctx.mail as any, config: ctx.config })
    const publishedPost = await AdPost.findById(postId).lean()
    assert.equal(publishedPost.status, 'published')
    assert.equal(publishedPost.targets[0].platformPostId, 'fb-retry-post')
    assert.equal(publishedPost.targets[0].attempts, 2)
    assert.equal(publishCalls, 2)
  } finally {
    globalThis.fetch = originalFetch
  }
})
