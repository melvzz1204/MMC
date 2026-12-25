export type Role = 'admin' | 'manager' | 'staff' | 'viewer'

export interface AuthUser {
  id: string
  email: string
  fullName: string
  role: Role
  status: 'active' | 'invited' | 'disabled'
  canViewFinancials: boolean
  permissions: string[]
}

export interface SessionPayload {
  user: AuthUser
  canViewWebsiteAnalytics: boolean
  accessToken: string
  refreshToken: string
  accessTokenExpiresAt: string
  refreshTokenExpiresAt: string
}

export interface LeadSummary {
  id: string
  publicId: string
  fullName: string
  email: string
  phone: string
  serviceId: string
  serviceLabel: string
  location: string
  message: string
  source: string
  sourceLabel: string
  utmSource: string
  utmMedium: string
  utmCampaign: string
  utmTerm: string
  utmContent: string
  referrer: string
  landingPath: string
  status: string
  statusLabel: string
  assigneeId: string | null
  assigneeName: string | null
  nextFollowUpAt: string | null
  estimatedValueCentavos: number | null
  lostReasonId: string | null
  lostReasonLabel: string
  lostNote: string
  convertedClientId: string | null
  convertedProjectId: string | null
  firstContactedAt: string | null
  lastActivityAt: string | null
  wonAt: string | null
  lostAt: string | null
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface LeadActivity {
  id: string
  type: string
  typeLabel: string
  body: string
  outcome: string
  actorName: string
  occurredAt: string
  createdAt: string
}

export interface LeadStatusHistoryEntry {
  id: string
  fromStatus: string | null
  fromStatusLabel: string | null
  toStatus: string
  toStatusLabel: string
  changedByName: string
  changedAt: string
  note: string
}

export interface LeadDetailResponse {
  lead: LeadSummary
  activities: LeadActivity[]
  statusHistory: LeadStatusHistoryEntry[]
  tasks: Array<{
    id: string
    title: string
    status: string
    priority: string
    dueAt: string | null
    assigneeName: string | null
  }>
  files: Array<{
    id: string
    originalName: string
    mimeType: string
    size: number
    uploaderName: string
    createdAt: string
  }>
  relatedProject: { id: string; title: string; code: string; stage: string } | null
  duplicates: Array<{
    id: string
    fullName: string
    status: string
    publicId: string
    createdAt: string
  }>
}

export interface LeadsPage {
  items: LeadSummary[]
  pagination: { page: number; limit: number; total: number; totalPages: number }
}

export interface HomeSummary {
  meta: {
    from: string
    to: string
    generatedAt: string
    range: string
    canViewWebsiteAnalytics: boolean
  }
  kpis: {
    newLeads: number
    openLeads: number
    uncontactedLeads: number
    oldestUncontactedHours: number
    overdueFollowUps: number
  }
  website: {
    pageViews: number
    uniqueVisitors: number
    sessions: number
    ctaClicks: number
    quoteSubmits: number
  } | null
  latestLeads: LeadSummary[]
  unreadNotifications: number
}

export interface WebsiteAnalytics {
  meta: {
    from: string
    to: string
    generatedAt: string
    range: string
    days: number
    canViewWebsiteAnalytics: boolean
  }
  pageViews: number
  uniqueVisitors: number
  sessions: number
  ctaClicks: number
  quoteSubmits: number
  topCtas: Array<{ label: string; count: number }>
  topPages: Array<{ path: string; count: number }>
  sources: Array<{ source: string; count: number }>
  trend: {
    unit: string
    points: Array<{ bucketStart: string; views: number; visitors: number }>
  }
}

export interface AdminNotification {
  id: string
  type: string
  title: string
  body: string
  link: string
  importance?: 'normal' | 'high'
  entityType: string
  entityId: string
  actorId: string | null
  actorName: string
  readAt: string | null
  createdAt: string
}

export interface NotificationsPayload {
  items: AdminNotification[]
  unreadCount: number
}

export interface UserOption {
  id: string
  fullName: string
  email: string
  role: string
}

export interface LossReason {
  id: string
  label: string
  sortOrder: number
  isActive: boolean
}

export type AdPlatform = 'facebook' | 'instagram' | 'tiktok' | 'linkedin'

export interface AdMedia {
  id: string
  kind: 'image' | 'video'
  mimeType: string
  originalName: string
  size: number
  width: number | null
  height: number | null
  durationSeconds: number | null
  previewUrl: string
  createdAt: string
}

export interface AdConnection {
  id: string
  platform: AdPlatform
  platformLabel: string
  accountId: string
  accountName: string
  accountHandle: string
  avatarUrl: string
  status: 'connected' | 'expired' | 'revoked'
  expiresAt: string | null
  connected: boolean
  directPublishEnabled: boolean
  createdAt: string
  updatedAt: string
}

export interface AdPlatformInfo {
  platform: AdPlatform
  label: string
  configured: boolean
  directPublishEnabled: boolean
  connections: AdConnection[]
}

export interface AdsConnectionsResponse {
  platforms: AdPlatformInfo[]
  connections: AdConnection[]
}

export interface AdPostTarget {
  id: string
  platform: AdPlatform
  platformLabel: string
  connectionId: string
  accountName: string
  status: 'pending' | 'publishing' | 'published' | 'failed'
  platformPostId: string
  errorCode: string
  errorMessage: string
  attempts: number
  publishedAt: string | null
}

export interface AdPost {
  id: string
  caption: string
  status: 'publishing' | 'published' | 'partial' | 'failed'
  media: {
    id: string
    kind: 'image' | 'video'
    mimeType: string
    originalName: string
    width: number | null
    height: number | null
    durationSeconds: number | null
    previewUrl: string
  } | null
  targets: AdPostTarget[]
  createdAt: string
  updatedAt: string
}
