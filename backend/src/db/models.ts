import { randomUUID } from 'node:crypto'
import mongoose, { Schema, model, type Model } from 'mongoose'
import {
  ACTIVITY_TYPES,
  LEAD_SOURCE_OPTIONS,
  LEAD_STATUSES,
  PROJECT_STAGES,
  ROLES,
  SERVICE_CATALOG,
  TASK_PRIORITIES,
  TASK_STATUSES,
  normalizeEmail,
  normalizePhone,
} from '@mmc/shared'

const { ObjectId } = Schema.Types

const timestamps = { timestamps: true } as const

const userSchema = new Schema(
  {
    emailNormalized: { type: String, required: true },
    email: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    role: { type: String, enum: ROLES, required: true, default: 'staff' },
    status: { type: String, enum: ['invited', 'active', 'disabled'], default: 'active' },
    passwordHash: { type: String, select: false },
    canViewFinancials: { type: Boolean, default: false },
    lastLoginAt: { type: Date, default: null },
    invitedBy: { type: ObjectId, ref: 'User', default: null },
  },
  { ...timestamps, collection: 'users' },
)
userSchema.index({ emailNormalized: 1 }, { unique: true })
userSchema.index({ role: 1, status: 1 })

const sessionSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true },
    csrfToken: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    absoluteExpiresAt: { type: Date, required: true },
    lastSeenAt: { type: Date, default: Date.now },
    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
  },
  { ...timestamps, collection: 'sessions' },
)
sessionSchema.index({ tokenHash: 1 }, { unique: true })
sessionSchema.index({ userId: 1 })
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

const invitationSchema = new Schema(
  {
    email: { type: String, required: true },
    emailNormalized: { type: String, required: true },
    fullName: { type: String, required: true },
    role: { type: String, enum: ROLES, required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    invitedBy: { type: ObjectId, ref: 'User', required: true },
    acceptedAt: { type: Date, default: null },
  },
  { ...timestamps, collection: 'invitations' },
)
invitationSchema.index({ tokenHash: 1 }, { unique: true })
invitationSchema.index({ emailNormalized: 1, acceptedAt: 1 })
invitationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

const passwordResetTokenSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { ...timestamps, collection: 'password_reset_tokens' },
)
passwordResetTokenSchema.index({ tokenHash: 1 }, { unique: true })
passwordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

const lossReasonSchema = new Schema(
  {
    label: { type: String, required: true, trim: true },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: ObjectId, ref: 'User', default: null },
  },
  { ...timestamps, collection: 'loss_reasons' },
)
lossReasonSchema.index({ isActive: 1, sortOrder: 1 })

const serviceSchema = new Schema(
  {
    _id: { type: String, required: true },
    title: { type: String, required: true },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { ...timestamps, collection: 'services' },
)

const settingsSchema = new Schema(
  {
    _id: { type: String, default: 'company' },
    company: {
      name: { type: String, default: 'M.M. Carpio Construction Services' },
      email: { type: String, default: 'mmcarpioconstruct@gmail.com' },
      phone: { type: String, default: '(02) 8995-8023 / 0921 780 1834' },
      address: {
        type: String,
        default: 'Block 6, Lot 6, Phase 3A, Eastwood Greenview, San Isidro, 1860 Rodriguez (Montalban), Rizal',
      },
    },
    targets: {
      firstResponseMinutes: { type: Number, default: 240 },
      staleLeadDays: { type: Number, default: 7 },
      projectUpdateStaleDays: { type: Number, default: 7 },
    },
  },
  { ...timestamps, collection: 'settings' },
)

const leadSchema = new Schema(
  {
    publicId: { type: String, default: () => randomUUID() },
    legacyId: { type: String, default: undefined },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true },
    emailNormalized: { type: String, required: true },
    phone: { type: String, required: true, trim: true },
    phoneNormalized: { type: String, required: true },
    serviceId: { type: String, required: true },
    location: { type: String, required: true, trim: true },
    message: { type: String, required: true },
    consent: { type: Boolean, required: true, default: true },
    estimatedValueCentavos: { type: Number, default: null, min: 0 },
    source: {
      type: String,
      enum: LEAD_SOURCE_OPTIONS.map((option) => option.value),
      default: 'website',
    },
    utmSource: { type: String, default: '' },
    utmMedium: { type: String, default: '' },
    utmCampaign: { type: String, default: '' },
    utmTerm: { type: String, default: '' },
    utmContent: { type: String, default: '' },
    referrer: { type: String, default: '' },
    landingPath: { type: String, default: '' },
    status: { type: String, enum: LEAD_STATUSES, default: 'new' },
    assigneeId: { type: ObjectId, ref: 'User', default: null },
    createdBy: { type: ObjectId, ref: 'User', default: null },
    nextFollowUpAt: { type: Date, default: null },
    lostReasonId: { type: ObjectId, ref: 'LossReason', default: null },
    lostReasonLabel: { type: String, default: '' },
    lostNote: { type: String, default: '' },
    convertedClientId: { type: ObjectId, ref: 'Client', default: null },
    convertedProjectId: { type: ObjectId, ref: 'Project', default: null },
    firstContactedAt: { type: Date, default: null },
    lastActivityAt: { type: Date, default: null },
    wonAt: { type: Date, default: null },
    lostAt: { type: Date, default: null },
    archivedAt: { type: Date, default: null },
  },
  { ...timestamps, collection: 'leads' },
)
leadSchema.index({ publicId: 1 }, { unique: true })
leadSchema.index({ legacyId: 1 }, { unique: true, sparse: true })
leadSchema.index({ status: 1, assigneeId: 1, createdAt: -1 })
leadSchema.index({ createdAt: -1 })
leadSchema.index({ emailNormalized: 1 })
leadSchema.index({ phoneNormalized: 1 })
leadSchema.index({ nextFollowUpAt: 1 })
leadSchema.index({ serviceId: 1 })
leadSchema.index({ source: 1 })
leadSchema.index({ assigneeId: 1 })
leadSchema.index({ convertedClientId: 1 })
leadSchema.index({ status: 1, lastActivityAt: -1 })

const leadStatusHistorySchema = new Schema(
  {
    leadId: { type: ObjectId, ref: 'Lead', required: true },
    fromStatus: { type: String, default: null },
    toStatus: { type: String, required: true },
    changedBy: { type: ObjectId, ref: 'User', default: null },
    changedAt: { type: Date, default: Date.now },
    note: { type: String, default: '' },
  },
  { collection: 'lead_status_history' },
)
leadStatusHistorySchema.index({ leadId: 1, changedAt: -1 })
leadStatusHistorySchema.index({ toStatus: 1, changedAt: -1 })

const leadActivitySchema = new Schema(
  {
    leadId: { type: ObjectId, ref: 'Lead', default: null },
    projectId: { type: ObjectId, ref: 'Project', default: null },
    kind: { type: String, enum: ACTIVITY_TYPES, required: true },
    body: { type: String, required: true },
    outcome: { type: String, default: '' },
    actorId: { type: ObjectId, ref: 'User', default: null },
    actorName: { type: String, default: '' },
    occurredAt: { type: Date, default: Date.now },
  },
  { ...timestamps, collection: 'lead_activities' },
)
leadActivitySchema.index({ leadId: 1, occurredAt: -1 })
leadActivitySchema.index({ projectId: 1, occurredAt: -1 })
leadActivitySchema.index({ actorId: 1, occurredAt: -1 })

const clientContactSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    role: { type: String, default: '' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
  },
  { _id: true },
)

const clientSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ['company', 'individual'], default: 'company' },
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    address: { type: String, default: '' },
    contacts: { type: [clientContactSchema], default: [] },
    createdBy: { type: ObjectId, ref: 'User', default: null },
    archivedAt: { type: Date, default: null },
  },
  { ...timestamps, collection: 'clients' },
)
clientSchema.index({ name: 1 })
clientSchema.index({ email: 1 })

const projectSchema = new Schema(
  {
    code: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    clientId: { type: ObjectId, ref: 'Client', required: true },
    sourceLeadId: { type: ObjectId, ref: 'Lead', default: null },
    conversionKey: { type: String, default: undefined },
    serviceIds: { type: [String], default: [] },
    location: { type: String, default: '' },
    stage: { type: String, enum: PROJECT_STAGES, default: 'planning' },
    estimatedValueCentavos: { type: Number, default: null, min: 0 },
    contractValueCentavos: { type: Number, default: null, min: 0 },
    targetStartDate: { type: Date, default: null },
    targetEndDate: { type: Date, default: null },
    actualStartDate: { type: Date, default: null },
    actualEndDate: { type: Date, default: null },
    managerId: { type: ObjectId, ref: 'User', default: null },
    createdBy: { type: ObjectId, ref: 'User', default: null },
    progressUpdatedAt: { type: Date, default: Date.now },
    archivedAt: { type: Date, default: null },
  },
  { ...timestamps, collection: 'projects' },
)
projectSchema.index({ code: 1 }, { unique: true })
projectSchema.index({ conversionKey: 1 }, { unique: true, sparse: true })
projectSchema.index({ clientId: 1 })
projectSchema.index({ stage: 1, managerId: 1 })
projectSchema.index({ sourceLeadId: 1 })
projectSchema.index({ targetEndDate: 1 })

const projectMemberSchema = new Schema(
  {
    projectId: { type: ObjectId, ref: 'Project', required: true },
    userId: { type: ObjectId, ref: 'User', required: true },
    addedBy: { type: ObjectId, ref: 'User', default: null },
  },
  { ...timestamps, collection: 'project_members' },
)
projectMemberSchema.index({ projectId: 1, userId: 1 }, { unique: true })
projectMemberSchema.index({ userId: 1 })

const milestoneSchema = new Schema(
  {
    projectId: { type: ObjectId, ref: 'Project', required: true },
    title: { type: String, required: true, trim: true },
    dueAt: { type: Date, default: null },
    notes: { type: String, default: '' },
    completedAt: { type: Date, default: null },
    createdBy: { type: ObjectId, ref: 'User', default: null },
  },
  { ...timestamps, collection: 'milestones' },
)
milestoneSchema.index({ projectId: 1, dueAt: 1 })
milestoneSchema.index({ dueAt: 1, completedAt: 1 })

const taskSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    projectId: { type: ObjectId, ref: 'Project', default: null },
    leadId: { type: ObjectId, ref: 'Lead', default: null },
    assigneeId: { type: ObjectId, ref: 'User', default: null },
    dueAt: { type: Date, default: null },
    priority: { type: String, enum: TASK_PRIORITIES, default: 'medium' },
    status: { type: String, enum: TASK_STATUSES, default: 'open' },
    completedAt: { type: Date, default: null },
    createdBy: { type: ObjectId, ref: 'User', default: null },
  },
  { ...timestamps, collection: 'tasks' },
)
taskSchema.index({ assigneeId: 1, status: 1, dueAt: 1 })
taskSchema.index({ projectId: 1, status: 1 })
taskSchema.index({ leadId: 1, status: 1 })
taskSchema.index({ dueAt: 1, status: 1 })

const fileSchema = new Schema(
  {
    entityType: { type: String, enum: ['lead', 'client', 'project'], required: true },
    entityId: { type: ObjectId, required: true },
    originalName: { type: String, required: true },
    storageKey: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    uploadedBy: { type: ObjectId, ref: 'User', required: true },
    uploaderName: { type: String, default: '' },
  },
  { ...timestamps, collection: 'files' },
)
fileSchema.index({ entityType: 1, entityId: 1, createdAt: -1 })

const counterSchema = new Schema(
  {
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
  },
  { collection: 'counters' },
)

const jobSchema = new Schema(
  {
    type: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: ['queued', 'processing', 'completed', 'failed', 'dead'],
      default: 'queued',
    },
    runAt: { type: Date, default: Date.now },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 3 },
    lockedAt: { type: Date, default: null },
    lockedBy: { type: String, default: null },
    idempotencyKey: { type: String, default: undefined },
    lastError: { type: String, default: null },
    completedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
  },
  { ...timestamps, collection: 'jobs' },
)
jobSchema.index({ status: 1, runAt: 1 })
jobSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true })
jobSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

const auditLogSchema = new Schema(
  {
    actorId: { type: ObjectId, ref: 'User', default: null },
    actorName: { type: String, default: 'System' },
    actorRole: { type: String, default: '' },
    action: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: String, default: '' },
    summary: { type: String, default: '' },
    changes: { type: Schema.Types.Mixed, default: null },
    ip: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: 'audit_logs' },
)
auditLogSchema.index({ createdAt: -1 })
auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 })

const analyticsEventSchema = new Schema(
  {
    name: { type: String, required: true },
    visitorId: { type: String, required: true },
    sessionId: { type: String, required: true },
    path: { type: String, required: true },
    label: { type: String, default: '' },
    referrerHost: { type: String, default: '' },
    referrerPath: { type: String, default: '' },
    utmSource: { type: String, default: '' },
    utmMedium: { type: String, default: '' },
    utmCampaign: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: 'analytics_events' },
)
analyticsEventSchema.index({ name: 1, createdAt: -1 })
analyticsEventSchema.index({ visitorId: 1, createdAt: -1 })
analyticsEventSchema.index({ createdAt: -1 })
analyticsEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 63072000 })

const notificationSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, default: '' },
    link: { type: String, default: '' },
    importance: { type: String, enum: ['normal', 'high'], default: 'normal' },
    entityType: { type: String, default: '' },
    entityId: { type: String, default: '' },
    actorId: { type: ObjectId, ref: 'User', default: null },
    actorName: { type: String, default: '' },
    readAt: { type: Date, default: null },
  },
  { ...timestamps, collection: 'notifications' },
)
notificationSchema.index({ userId: 1, createdAt: -1 })
notificationSchema.index({ userId: 1, readAt: 1 })
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 })

const mobileSessionSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true },
    accessTokenHash: { type: String, required: true },
    refreshTokenHash: { type: String, required: true },
    accessExpiresAt: { type: Date, required: true },
    refreshExpiresAt: { type: Date, required: true },
    lastUsedAt: { type: Date, default: Date.now },
    deviceName: { type: String, default: '' },
    platform: { type: String, enum: ['android', 'ios', ''], default: '' },
    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
  },
  { ...timestamps, collection: 'mobile_sessions' },
)
mobileSessionSchema.index({ accessTokenHash: 1 }, { unique: true })
mobileSessionSchema.index({ refreshTokenHash: 1 }, { unique: true })
mobileSessionSchema.index({ userId: 1 })
mobileSessionSchema.index({ refreshExpiresAt: 1 }, { expireAfterSeconds: 0 })

const pushTokenSchema = new Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true },
    token: { type: String, required: true },
    platform: { type: String, enum: ['android', 'ios'], required: true },
    deviceName: { type: String, default: '' },
    appVersion: { type: String, default: '' },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { ...timestamps, collection: 'push_tokens' },
)
pushTokenSchema.index({ token: 1 }, { unique: true })
pushTokenSchema.index({ userId: 1 })

const adMediaSchema = new Schema(
  {
    uploadedBy: { type: ObjectId, ref: 'User', required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
    durationSeconds: { type: Number, default: null },
    kind: { type: String, enum: ['image', 'video'], required: true },
    storageKey: { type: String, required: true },
  },
  { ...timestamps, collection: 'ad_media' },
)
adMediaSchema.index({ createdAt: -1 })

const socialConnectionSchema = new Schema(
  {
    platform: { type: String, enum: ['facebook', 'instagram', 'tiktok', 'linkedin'], required: true },
    accountId: { type: String, required: true },
    accountName: { type: String, required: true },
    accountHandle: { type: String, default: '' },
    avatarUrl: { type: String, default: '' },
    accessTokenEnc: { type: String, required: true },
    refreshTokenEnc: { type: String, default: '' },
    expiresAt: { type: Date, default: null },
    scopes: { type: [String], default: [] },
    status: { type: String, enum: ['connected', 'expired', 'revoked'], default: 'connected' },
    connectedBy: { type: ObjectId, ref: 'User', default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { ...timestamps, collection: 'social_connections' },
)
socialConnectionSchema.index({ platform: 1, accountId: 1 }, { unique: true })

const adPostTargetSchema = new Schema(
  {
    platform: { type: String, enum: ['facebook', 'instagram', 'tiktok', 'linkedin'], required: true },
    connectionId: { type: ObjectId, ref: 'SocialConnection', required: true },
    accountName: { type: String, default: '' },
    status: {
      type: String,
      enum: ['pending', 'publishing', 'published', 'failed'],
      default: 'pending',
    },
    platformPostId: { type: String, default: '' },
    errorCode: { type: String, default: '' },
    errorMessage: { type: String, default: '' },
    attempts: { type: Number, default: 0 },
    publishedAt: { type: Date, default: null },
  },
  { _id: true },
)

const adPostSchema = new Schema(
  {
    uploaderId: { type: ObjectId, ref: 'User', required: true },
    mediaId: { type: ObjectId, ref: 'AdMedia', required: true },
    caption: { type: String, default: '' },
    status: {
      type: String,
      enum: ['publishing', 'published', 'partial', 'failed'],
      default: 'publishing',
    },
    targets: { type: [adPostTargetSchema], default: [] },
  },
  { ...timestamps, collection: 'ad_posts' },
)
adPostSchema.index({ createdAt: -1 })
adPostSchema.index({ uploaderId: 1, createdAt: -1 })

const oauthStateSchema = new Schema(
  {
    stateHash: { type: String, required: true },
    userId: { type: ObjectId, ref: 'User', required: true },
    platform: { type: String, enum: ['facebook', 'instagram', 'tiktok', 'linkedin'], required: true },
    expiresAt: { type: Date, required: true },
  },
  { ...timestamps, collection: 'ad_oauth_states' },
)
oauthStateSchema.index({ stateHash: 1 }, { unique: true })
oauthStateSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const AdMedia: Model<any> = model('AdMedia', adMediaSchema)
export const SocialConnection: Model<any> = model('SocialConnection', socialConnectionSchema)
export const AdPost: Model<any> = model('AdPost', adPostSchema)
export const OAuthState: Model<any> = model('OAuthState', oauthStateSchema)

export const AnalyticsEvent: Model<any> = model('AnalyticsEvent', analyticsEventSchema)
export const Notification: Model<any> = model('Notification', notificationSchema)
export const MobileSession: Model<any> = model('MobileSession', mobileSessionSchema)
export const PushToken: Model<any> = model('PushToken', pushTokenSchema)

export const User: Model<any> = model('User', userSchema)
export const Session: Model<any> = model('Session', sessionSchema)
export const Invitation: Model<any> = model('Invitation', invitationSchema)
export const PasswordResetToken: Model<any> = model('PasswordResetToken', passwordResetTokenSchema)
export const LossReason: Model<any> = model('LossReason', lossReasonSchema)
export const Service: Model<any> = model('Service', serviceSchema)
export const Settings: Model<any> = model('Settings', settingsSchema)
export const Lead: Model<any> = model('Lead', leadSchema)
export const LeadStatusHistory: Model<any> = model('LeadStatusHistory', leadStatusHistorySchema)
export const LeadActivity: Model<any> = model('LeadActivity', leadActivitySchema)
export const Client: Model<any> = model('Client', clientSchema)
export const Project: Model<any> = model('Project', projectSchema)
export const ProjectMember: Model<any> = model('ProjectMember', projectMemberSchema)
export const Milestone: Model<any> = model('Milestone', milestoneSchema)
export const Task: Model<any> = model('Task', taskSchema)
export const FileRecord: Model<any> = model('File', fileSchema)
export const Counter: Model<any> = model('Counter', counterSchema)
export const Job: Model<any> = model('Job', jobSchema)
export const AuditLog: Model<any> = model('AuditLog', auditLogSchema)

export { SERVICE_CATALOG, normalizeEmail, normalizePhone, mongoose }
