import type { AdPlatform } from '@mmc/shared'
import type { AppConfig } from '../../config/env'

export class AdsConnectorError extends Error {
  code: string
  authExpired: boolean

  constructor(message: string, options: { code?: string; authExpired?: boolean } = {}) {
    super(message)
    this.name = 'AdsConnectorError'
    this.code = options.code ?? 'PLATFORM_ERROR'
    this.authExpired = Boolean(options.authExpired)
  }
}

export interface AdsConnectionInput {
  platform: AdPlatform
  accountId: string
  accountName: string
  accountHandle?: string
  avatarUrl?: string
  accessToken: string
  refreshToken?: string
  expiresAt?: Date | null
  scopes?: string[]
  metadata?: Record<string, unknown>
}

export interface PublishContext {
  connection: any
  media: any
  caption: string
  accessToken: string
  signedUrl: string
  mediaBuffer: () => Promise<Buffer>
}

export interface AdsConnector {
  platform: AdPlatform
  isConfigured: (config: AppConfig) => boolean
  isDirectPublishEnabled: (config: AppConfig) => boolean
  buildAuthUrl: (config: AppConfig, state: string) => string
  handleCallback: (config: AppConfig, code: string, statePlatform: string) => Promise<AdsConnectionInput[]>
  publish: (config: AppConfig, context: PublishContext) => Promise<{ platformPostId: string }>
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function connectorError(message: string, code = 'PLATFORM_ERROR', authExpired = false) {
  return new AdsConnectorError(message, { code, authExpired })
}

function oauthRedirectUri(config: AppConfig, platform: 'meta' | 'linkedin' | 'tiktok') {
  return `${config.ads.oauthBaseUrl}/api/mobile/ads/oauth/${platform}/callback`
}

async function requestJson(
  url: string,
  init: RequestInit,
  fallbackMessage: string,
  options: { authAware?: boolean } = {},
) {
  let response: Response
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) })
  } catch {
    throw connectorError('Could not reach the social platform. Please try again.', 'NETWORK_ERROR')
  }
  const text = await response.text().catch(() => '')
  let body: any
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = null
  }
  if (!response.ok) {
    const graphError = body?.error
    const code = String(graphError?.code ?? body?.code ?? response.status)
    const authExpired =
      Boolean(options.authAware) &&
      (response.status === 401 ||
        response.status === 403 ||
        code === '190' ||
        String(graphError?.message ?? '').toLowerCase().includes('access token'))
    const message =
      typeof graphError === 'object' && graphError?.message
        ? String(graphError.message)
        : typeof body?.message === 'string'
          ? body.message
          : typeof body?.error_description === 'string'
            ? body.error_description
            : fallbackMessage
    throw connectorError(message.slice(0, 240), `HTTP_${response.status}`, authExpired)
  }
  return { body, response }
}

// ---------- Meta (Facebook Page + Instagram Business) ----------

const META_SCOPES = [
  'pages_show_list',
  'pages_read_engagement',
  'pages_manage_posts',
  'instagram_basic',
  'instagram_content_publish',
  'business_management',
]

const metaConnector: AdsConnector = {
  platform: 'facebook',
  isConfigured: (config) => Boolean(config.ads.meta.appId && config.ads.meta.appSecret),
  isDirectPublishEnabled: (config) => Boolean(config.ads.meta.appId && config.ads.meta.appSecret),
  buildAuthUrl: (config, state) => {
    const params = new URLSearchParams({
      client_id: config.ads.meta.appId,
      redirect_uri: oauthRedirectUri(config, 'meta'),
      state,
      scope: META_SCOPES.join(','),
      response_type: 'code',
    })
    return `https://www.facebook.com/${config.ads.meta.graphVersion}/dialog/oauth?${params.toString()}`
  },
  async handleCallback(config, code) {
    const redirectUri = oauthRedirectUri(config, 'meta')
    const graph = `https://graph.facebook.com/${config.ads.meta.graphVersion}`
    const shortParams = new URLSearchParams({
      client_id: config.ads.meta.appId,
      client_secret: config.ads.meta.appSecret,
      redirect_uri: redirectUri,
      code,
    })
    const short = await requestJson(
      `${graph}/oauth/access_token?${shortParams.toString()}`,
      { method: 'GET' },
      'Could not connect to Facebook.',
    )
    const shortToken = String(short.body?.access_token ?? '')
    if (!shortToken) throw connectorError('Facebook did not return an access token.', 'OAUTH_FAILED')

    const longParams = new URLSearchParams({
      grant_type: 'fb_exchange_token',
      client_id: config.ads.meta.appId,
      client_secret: config.ads.meta.appSecret,
      fb_exchange_token: shortToken,
    })
    const long = await requestJson(
      `${graph}/oauth/access_token?${longParams.toString()}`,
      { method: 'GET' },
      'Could not finish Facebook login.',
    )
    const longToken = String(long.body?.access_token ?? shortToken)

    const pageParams = new URLSearchParams({
      fields:
        'id,name,access_token,picture,instagram_business_account{id,username,profile_picture_url}',
      limit: '100',
      access_token: longToken,
    })
    const pagesResult = await requestJson(
      `${graph}/me/accounts?${pageParams.toString()}`,
      { method: 'GET' },
      'Could not read your Facebook Pages.',
      { authAware: true },
    )
    const pages: any[] = Array.isArray(pagesResult.body?.data) ? pagesResult.body.data : []
    if (pages.length === 0) {
      throw connectorError(
        'No Facebook Page was found for this account. Make sure you manage a Page.',
        'NO_PAGE',
      )
    }
    const connections: AdsConnectionInput[] = []
    for (const page of pages) {
      const pageToken = String(page.access_token ?? longToken)
      connections.push({
        platform: 'facebook',
        accountId: String(page.id),
        accountName: String(page.name ?? 'Facebook Page'),
        avatarUrl: String(page.picture?.data?.url ?? ''),
        accessToken: pageToken,
        scopes: META_SCOPES,
        metadata: { pageId: String(page.id) },
      })
      const ig = page.instagram_business_account
      if (ig?.id) {
        connections.push({
          platform: 'instagram',
          accountId: String(ig.id),
          accountName: String(ig.username ? `@${ig.username}` : `${page.name} Instagram`),
          accountHandle: String(ig.username ?? ''),
          avatarUrl: String(ig.profile_picture_url ?? ''),
          accessToken: pageToken,
          scopes: META_SCOPES,
          metadata: { pageId: String(page.id), igUserId: String(ig.id) },
        })
      }
    }
    return connections
  },
  async publish(config, context) {
    const graph = `https://graph.facebook.com/${config.ads.meta.graphVersion}`
    const { connection, media, caption, accessToken, signedUrl } = context
    if (connection.platform === 'facebook') {
      if (media.kind === 'image') {
        const body = new URLSearchParams({
          url: signedUrl,
          message: caption,
          access_token: accessToken,
        })
        const result = await requestJson(
          `${graph}/${connection.accountId}/photos`,
          { method: 'POST', body },
          'Facebook could not publish this image.',
          { authAware: true },
        )
        const id = String(result.body?.post_id ?? result.body?.id ?? '')
        if (!id) throw connectorError('Facebook did not return a post ID.', 'PUBLISH_FAILED')
        return { platformPostId: id }
      }
      const body = new URLSearchParams({
        file_url: signedUrl,
        description: caption,
        access_token: accessToken,
      })
      const result = await requestJson(
        `${graph}/${connection.accountId}/videos`,
        { method: 'POST', body },
        'Facebook could not publish this video.',
        { authAware: true },
      )
      const id = String(result.body?.id ?? '')
      if (!id) throw connectorError('Facebook did not return a video ID.', 'PUBLISH_FAILED')
      return { platformPostId: id }
    }

    const igUserId = String(connection.metadata?.igUserId ?? connection.accountId)
    const containerBody = new URLSearchParams({ caption, access_token: accessToken })
    if (media.kind === 'image') {
      containerBody.set('image_url', signedUrl)
    } else {
      containerBody.set('media_type', 'REELS')
      containerBody.set('video_url', signedUrl)
    }
    const container = await requestJson(
      `${graph}/${igUserId}/media`,
      { method: 'POST', body: containerBody },
      'Instagram could not create this post.',
      { authAware: true },
    )
    const creationId = String(container.body?.id ?? '')
    if (!creationId) throw connectorError('Instagram did not return a media container.', 'PUBLISH_FAILED')

    for (let attempt = 0; attempt < 12; attempt += 1) {
      const statusParams = new URLSearchParams({
        fields: 'status_code,status',
        access_token: accessToken,
      })
      const status = await requestJson(
        `${graph}/${creationId}?${statusParams.toString()}`,
        { method: 'GET' },
        'Instagram could not check upload status.',
        { authAware: true },
      )
      const code = String(status.body?.status_code ?? '')
      if (code === 'FINISHED' || code === 'PUBLISHED') break
      if (code === 'ERROR' || code === 'EXPIRED') {
        throw connectorError(
          String(status.body?.status ?? 'Instagram could not process this media.'),
          'MEDIA_PROCESSING_FAILED',
        )
      }
      if (attempt === 11) {
        throw connectorError('Instagram is still processing this media. Try again shortly.', 'MEDIA_PROCESSING_TIMEOUT')
      }
      await sleep(5_000)
    }

    const publishBody = new URLSearchParams({
      creation_id: creationId,
      access_token: accessToken,
    })
    const published = await requestJson(
      `${graph}/${igUserId}/media_publish`,
      { method: 'POST', body: publishBody },
      'Instagram could not publish this post.',
      { authAware: true },
    )
    const id = String(published.body?.id ?? '')
    if (!id) throw connectorError('Instagram did not return a post ID.', 'PUBLISH_FAILED')
    return { platformPostId: id }
  },
}

// ---------- LinkedIn ----------

const linkedinConnector: AdsConnector = {
  platform: 'linkedin',
  isConfigured: (config) => Boolean(config.ads.linkedin.clientId && config.ads.linkedin.clientSecret),
  isDirectPublishEnabled: (config) =>
    Boolean(
      config.ads.linkedin.clientId &&
        config.ads.linkedin.clientSecret &&
        config.ads.linkedin.organizationId,
    ),
  buildAuthUrl: (config, state) => {
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: config.ads.linkedin.clientId,
      redirect_uri: oauthRedirectUri(config, 'linkedin'),
      state,
      scope: config.ads.linkedin.scopes,
    })
    return `https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`
  },
  async handleCallback(config, code) {
    const organizationId = config.ads.linkedin.organizationId
    if (!organizationId) {
      throw connectorError(
        'Set LINKEDIN_ORGANIZATION_ID on the server before connecting LinkedIn.',
        'NOT_CONFIGURED',
      )
    }
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: oauthRedirectUri(config, 'linkedin'),
      client_id: config.ads.linkedin.clientId,
      client_secret: config.ads.linkedin.clientSecret,
    })
    const token = await requestJson(
      'https://www.linkedin.com/oauth/v2/accessToken',
      { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body },
      'Could not connect to LinkedIn.',
    )
    const accessToken = String(token.body?.access_token ?? '')
    if (!accessToken) throw connectorError('LinkedIn did not return an access token.', 'OAUTH_FAILED')
    const expiresIn = Number(token.body?.expires_in ?? 0)
    let accountName = `LinkedIn Page ${organizationId}`
    try {
      const info = await requestJson(
        `https://api.linkedin.com/rest/organizations/${encodeURIComponent(organizationId)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'LinkedIn-Version': config.ads.linkedin.apiVersion,
            'X-Restli-Protocol-Version': '2.0.0',
          },
        },
        'Could not read LinkedIn page details.',
        { authAware: true },
      )
      if (info.body?.localizedName) accountName = String(info.body.localizedName)
    } catch {
      // Organization details are optional; keep the fallback display name.
    }
    return [
      {
        platform: 'linkedin',
        accountId: organizationId,
        accountName,
        accessToken,
        refreshToken: String(token.body?.refresh_token ?? ''),
        expiresAt: expiresIn ? new Date(Date.now() + expiresIn * 1000) : null,
        scopes: config.ads.linkedin.scopes.split(/\s+/).filter(Boolean),
        metadata: { organizationUrn: `urn:li:organization:${organizationId}` },
      },
    ]
  },
  async publish(config, context) {
    const { connection, media, caption, accessToken } = context
    const organizationId = String(connection.metadata?.organizationId ?? connection.accountId)
    const owner = String(connection.metadata?.organizationUrn ?? `urn:li:organization:${organizationId}`)
    const headers = {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'LinkedIn-Version': config.ads.linkedin.apiVersion,
      'X-Restli-Protocol-Version': '2.0.0',
    }
    let mediaUrn: string
    if (media.kind === 'image') {
      const init = await requestJson(
        'https://api.linkedin.com/rest/images?action=initializeUpload',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ initializeUploadRequest: { owner } }),
        },
        'LinkedIn could not start the image upload.',
        { authAware: true },
      )
      const uploadUrl = String(init.body?.value?.uploadUrl ?? '')
      const imageUrn = String(init.body?.value?.image ?? '')
      if (!uploadUrl || !imageUrn) throw connectorError('LinkedIn upload setup failed.', 'UPLOAD_FAILED')
      const bytes = await context.mediaBuffer()
      let uploaded: Response
      try {
        uploaded = await fetch(uploadUrl, {
          method: 'PUT',
          headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': media.mimeType },
          body: new Uint8Array(bytes),
          signal: AbortSignal.timeout(60_000),
        })
      } catch {
        throw connectorError('LinkedIn image upload timed out.', 'UPLOAD_FAILED')
      }
      if (!uploaded.ok) throw connectorError('LinkedIn rejected the image upload.', 'UPLOAD_FAILED')
      mediaUrn = imageUrn
    } else {
      const bytes = await context.mediaBuffer()
      const init = await requestJson(
        'https://api.linkedin.com/rest/videos?action=initializeUpload',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            initializeUploadRequest: {
              owner,
              fileSize: bytes.length,
              uploadCaptions: false,
              uploadThumbnail: false,
            },
          }),
        },
        'LinkedIn could not start the video upload.',
        { authAware: true },
      )
      const value = init.body?.value
      const instructions: any[] = Array.isArray(value?.uploadInstructions)
        ? value.uploadInstructions
        : []
      const videoUrn = String(value?.video ?? '')
      if (!videoUrn || instructions.length === 0) {
        throw connectorError('LinkedIn upload setup failed.', 'UPLOAD_FAILED')
      }
      const uploadedPartIds: string[] = []
      for (const instruction of instructions) {
        const first = Number(instruction.firstByte ?? 0)
        const last = Number(instruction.lastByte ?? bytes.length - 1)
        let partResponse: Response
        try {
          partResponse = await fetch(String(instruction.uploadUrl), {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': media.mimeType,
              'Content-Range': `bytes ${first}-${last}/${bytes.length}`,
            },
            body: new Uint8Array(bytes.subarray(first, last + 1)),
            signal: AbortSignal.timeout(90_000),
          })
        } catch {
          throw connectorError('LinkedIn video upload timed out.', 'UPLOAD_FAILED')
        }
        if (!partResponse.ok) throw connectorError('LinkedIn rejected the video upload.', 'UPLOAD_FAILED')
        const etag = partResponse.headers.get('etag') ?? partResponse.headers.get('ETag') ?? ''
        if (etag) uploadedPartIds.push(etag.replace(/^"|"$/g, ''))
      }
      await requestJson(
        'https://api.linkedin.com/rest/videos?action=finalizeUpload',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            finalizeUploadRequest: {
              video: videoUrn,
              uploadToken: String(value?.uploadToken ?? ''),
              uploadedPartIds,
            },
          }),
        },
        'LinkedIn could not finish the video upload.',
        { authAware: true },
      )
      mediaUrn = videoUrn
    }

    let postResponse: Response
    try {
      postResponse = await fetch('https://api.linkedin.com/rest/posts', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          author: owner,
          commentary: caption,
          visibility: 'PUBLIC',
          distribution: {
            feedDistribution: 'MAIN_FEED',
            targetEntities: [],
            thirdPartyDistributionChannels: [],
          },
          content: { media: { id: mediaUrn } },
          lifecycleState: 'PUBLISHED',
          isReshareDisabledByAuthor: false,
        }),
        signal: AbortSignal.timeout(30_000),
      })
    } catch {
      throw connectorError('Could not reach LinkedIn. Please try again.', 'NETWORK_ERROR')
    }
    if (!postResponse.ok) {
      const text = await postResponse.text().catch(() => '')
      throw connectorError(
        text.slice(0, 200) || 'LinkedIn could not publish this post.',
        `HTTP_${postResponse.status}`,
        postResponse.status === 401 || postResponse.status === 403,
      )
    }
    const id = postResponse.headers.get('x-restli-id') ?? postResponse.headers.get('X-RestLi-Id') ?? ''
    if (!id) {
      const result = await postResponse.json().catch(() => null)
      const fallback = String((result as any)?.id ?? '')
      if (!fallback) throw connectorError('LinkedIn did not return a post ID.', 'PUBLISH_FAILED')
      return { platformPostId: fallback }
    }
    return { platformPostId: id }
  },
}

// ---------- TikTok ----------

const tiktokConnector: AdsConnector = {
  platform: 'tiktok',
  isConfigured: (config) => Boolean(config.ads.tiktok.clientKey && config.ads.tiktok.clientSecret),
  isDirectPublishEnabled: (config) =>
    Boolean(
      config.ads.tiktok.directPublishEnabled &&
        config.ads.tiktok.clientKey &&
        config.ads.tiktok.clientSecret,
    ),
  buildAuthUrl: (config, state) => {
    const params = new URLSearchParams({
      client_key: config.ads.tiktok.clientKey,
      response_type: 'code',
      scope: 'user.info.basic,video.publish',
      redirect_uri: oauthRedirectUri(config, 'tiktok'),
      state,
    })
    return `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`
  },
  async handleCallback(config, code) {
    const redirectUri = oauthRedirectUri(config, 'tiktok')
    const token = await requestJson(
      'https://open.tiktokapis.com/v2/oauth/token/',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_key: config.ads.tiktok.clientKey,
          client_secret: config.ads.tiktok.clientSecret,
          code,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
        }),
      },
      'Could not connect to TikTok.',
    )
    const accessToken = String(token.body?.access_token ?? '')
    const openId = String(token.body?.open_id ?? '')
    if (!accessToken || !openId) throw connectorError('TikTok did not return an access token.', 'OAUTH_FAILED')
    let accountName = 'TikTok Account'
    let accountHandle = ''
    let avatarUrl = ''
    try {
      const info = await requestJson(
        `https://open.tiktokapis.com/v2/user/info/?fields=display_name,username,avatar_url`,
        { method: 'GET', headers: { Authorization: `Bearer ${accessToken}` } },
        'Could not read TikTok profile.',
        { authAware: true },
      )
      const user = info.body?.data?.user
      if (user?.display_name) accountName = String(user.display_name)
      if (user?.username) accountHandle = String(user.username)
      if (user?.avatar_url) avatarUrl = String(user.avatar_url)
    } catch {
      // Profile details are optional.
    }
    const expiresIn = Number(token.body?.expires_in ?? 0)
    return [
      {
        platform: 'tiktok',
        accountId: openId,
        accountName,
        accountHandle,
        avatarUrl,
        accessToken,
        refreshToken: String(token.body?.refresh_token ?? ''),
        expiresAt: expiresIn ? new Date(Date.now() + expiresIn * 1000) : null,
        scopes: ['user.info.basic', 'video.publish'],
        metadata: { openId },
      },
    ]
  },
  async publish(config, context) {
    if (!config.ads.tiktok.directPublishEnabled) {
      throw connectorError(
        'TikTok direct publishing is not approved yet. Use Share from phone instead.',
        'TIKTOK_NOT_APPROVED',
      )
    }
    const { media, caption, accessToken } = context
    if (media.kind !== 'video') {
      throw connectorError('TikTok only accepts videos.', 'MEDIA_NOT_SUPPORTED')
    }
    const bytes = await context.mediaBuffer()
    const init = await requestJson(
      'https://open.tiktokapis.com/v2/post/publish/video/init/',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: JSON.stringify({
          post_info: {
            title: caption.slice(0, 2200),
            privacy_level: config.ads.tiktok.privacyLevel,
            disable_duet: false,
            disable_comment: false,
            disable_stitch: false,
          },
          source_info: {
            source: 'FILE_UPLOAD',
            video_size: bytes.length,
            chunk_size: bytes.length,
            total_chunk_count: 1,
          },
        }),
      },
      'TikTok could not start the video upload.',
      { authAware: true },
    )
    const publishId = String(init.body?.data?.publish_id ?? '')
    const uploadUrl = String(init.body?.data?.upload_url ?? '')
    if (!publishId || !uploadUrl) {
      throw connectorError(
        String(init.body?.error?.message ?? 'TikTok upload setup failed.'),
        'UPLOAD_FAILED',
      )
    }
    let upload: Response
    try {
      upload = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Range': `bytes 0-${bytes.length - 1}/${bytes.length}`,
        },
        body: new Uint8Array(bytes),
        signal: AbortSignal.timeout(90_000),
      })
    } catch {
      throw connectorError('TikTok video upload timed out.', 'UPLOAD_FAILED')
    }
    if (!upload.ok) throw connectorError('TikTok rejected the video upload.', 'UPLOAD_FAILED')

    for (let attempt = 0; attempt < 6; attempt += 1) {
      await sleep(5_000)
      const status = await requestJson(
        'https://open.tiktokapis.com/v2/post/publish/status/fetch/',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json; charset=UTF-8',
          },
          body: JSON.stringify({ publish_id: publishId }),
        },
        'TikTok could not check upload status.',
        { authAware: true },
      )
      const state = String(status.body?.data?.status ?? '')
      if (state === 'PUBLISH_COMPLETE' || state === 'SEND_TO_USER_INBOX') {
        return { platformPostId: publishId }
      }
      if (state === 'FAILED') {
        throw connectorError(
          String(status.body?.data?.fail_reason ?? 'TikTok could not publish this video.'),
          'PUBLISH_FAILED',
        )
      }
    }
    return { platformPostId: publishId }
  },
}

export const ADS_CONNECTORS: Record<AdPlatform, AdsConnector> = {
  facebook: metaConnector,
  instagram: metaConnector,
  linkedin: linkedinConnector,
  tiktok: tiktokConnector,
}

export function isMetaPlatform(platform: string): boolean {
  return platform === 'facebook' || platform === 'instagram'
}

export function apiOAuthPlatform(platform: AdPlatform): 'meta' | 'linkedin' | 'tiktok' {
  if (platform === 'facebook' || platform === 'instagram') return 'meta'
  return platform
}
