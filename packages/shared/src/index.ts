import { z } from 'zod'

export const ROLES = ['admin', 'manager', 'staff', 'viewer'] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin',
  manager: 'Manager',
  staff: 'Staff',
  viewer: 'Viewer',
}

export const PERMISSIONS = [
  'leads.view',
  'leads.edit',
  'leads.assign',
  'leads.convert',
  'clients.view',
  'clients.edit',
  'projects.view',
  'projects.edit',
  'projects.manageMembers',
  'tasks.view',
  'tasks.edit',
  'files.view',
  'files.upload',
  'reports.view',
  'reports.export',
  'ads.manage',
  'settings.view',
  'settings.manage',
  'users.invite',
  'users.manage',
  'audit.view',
  'financials.view',
] as const
export type Permission = (typeof PERMISSIONS)[number]

const VIEW_PERMISSIONS: Permission[] = [
  'leads.view',
  'clients.view',
  'projects.view',
  'tasks.view',
  'files.view',
  'reports.view',
  'reports.export',
  'financials.view',
]

const MANAGER_PERMISSIONS: Permission[] = [
  ...VIEW_PERMISSIONS,
  'ads.manage',
  'leads.edit',
  'leads.assign',
  'leads.convert',
  'clients.edit',
  'projects.edit',
  'projects.manageMembers',
  'tasks.edit',
  'files.upload',
  'settings.view',
  'users.invite',
  'audit.view',
]

const STAFF_PERMISSIONS: Permission[] = [
  'leads.view',
  'leads.edit',
  'clients.view',
  'projects.view',
  'projects.edit',
  'tasks.view',
  'tasks.edit',
  'files.view',
  'files.upload',
  'reports.view',
]

export function permissionsForRole(role: Role, canViewFinancials = false): Permission[] {
  const base =
    role === 'admin'
      ? [...PERMISSIONS]
      : role === 'manager'
        ? [...MANAGER_PERMISSIONS]
        : role === 'staff'
          ? [...STAFF_PERMISSIONS]
          : [...VIEW_PERMISSIONS]

  if (role === 'staff' && canViewFinancials) {
    base.push('financials.view')
  }

  return [...new Set(base)]
}

export function hasPermission(
  role: Role,
  permission: Permission,
  canViewFinancials = false,
): boolean {
  return permissionsForRole(role, canViewFinancials).includes(permission)
}

export const SERVICE_CATALOG = [
  { id: 'design-build', title: 'Design & Build', sortOrder: 1 },
  { id: 'renovation', title: 'House & Building Renovation', sortOrder: 2 },
  { id: 'fit-out', title: 'General Fit-Out Works', sortOrder: 3 },
  { id: 'engineering-inspection', title: 'Engineering Services & Site Inspection', sortOrder: 4 },
  { id: 'supervision-management', title: 'Project Supervision & Management', sortOrder: 5 },
  { id: 'quantity-survey', title: 'Quantity Survey & Cost Estimates', sortOrder: 6 },
] as const

export const SERVICE_IDS = [...SERVICE_CATALOG.map((service) => service.id), 'not-sure'] as const
export type ServiceId = (typeof SERVICE_IDS)[number]

export const SERVICE_LABELS: Record<string, string> = {
  ...Object.fromEntries(SERVICE_CATALOG.map((service) => [service.id, service.title])),
  'not-sure': 'Not sure yet',
}

export const LEAD_STATUSES = [
  'new',
  'contacted',
  'qualified',
  'site_visit',
  'proposal_sent',
  'won',
  'lost',
  'archived',
] as const
export type LeadStatus = (typeof LEAD_STATUSES)[number]

export const OPEN_LEAD_STATUSES: LeadStatus[] = [
  'new',
  'contacted',
  'qualified',
  'site_visit',
  'proposal_sent',
]

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  qualified: 'Qualified',
  site_visit: 'Site Visit',
  proposal_sent: 'Proposal Sent',
  won: 'Won',
  lost: 'Lost',
  archived: 'Archived',
}

export const LEAD_SOURCE_OPTIONS = [
  { value: 'website', label: 'Website form' },
  { value: 'google', label: 'Google / search' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'referral', label: 'Referral' },
  { value: 'returning_client', label: 'Returning client' },
  { value: 'walk_in', label: 'Walk-in / phone' },
  { value: 'other', label: 'Other' },
] as const

export const LEAD_SOURCE_LABELS: Record<string, string> = Object.fromEntries(
  LEAD_SOURCE_OPTIONS.map((option) => [option.value, option.label]),
)

export const ACTIVITY_TYPES = ['note', 'call', 'email', 'meeting', 'site_visit'] as const
export type ActivityType = (typeof ACTIVITY_TYPES)[number]

export const CONTACT_ACTIVITY_TYPES: ActivityType[] = ['call', 'email', 'meeting', 'site_visit']

export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  note: 'Note',
  call: 'Call',
  email: 'Email',
  meeting: 'Meeting',
  site_visit: 'Site visit',
}

export const PROJECT_STAGES = [
  'draft',
  'planning',
  'in_progress',
  'on_hold',
  'completed',
  'cancelled',
] as const
export type ProjectStage = (typeof PROJECT_STAGES)[number]

export const PROJECT_STAGE_LABELS: Record<ProjectStage, string> = {
  draft: 'Draft',
  planning: 'Planning',
  in_progress: 'In Progress',
  on_hold: 'On Hold',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

export const ACTIVE_PROJECT_STAGES: ProjectStage[] = ['draft', 'planning', 'in_progress', 'on_hold']

export const TASK_STATUSES = ['open', 'in_progress', 'done', 'cancelled'] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  done: 'Done',
  cancelled: 'Cancelled',
}

export const TASK_PRIORITIES = ['low', 'medium', 'high'] as const
export type TaskPriority = (typeof TASK_PRIORITIES)[number]

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
}

export const DEFAULT_LOSS_REASONS = [
  'Price / budget',
  'Timeline / start date',
  'Scope does not fit our services',
  'Chose another contractor',
  'Project cancelled or deferred',
  'Could not reach lead',
  'Other',
]

export const OBJECT_ID_PATTERN = /^[0-9a-fA-F]{24}$/

export const objectIdSchema = z.string().regex(OBJECT_ID_PATTERN, 'Invalid identifier.')

export const optionalDateSchema = z
  .string()
  .trim()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Enter a valid date.')
  .nullable()
  .optional()

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address.').max(120)
export const passwordSchema = z
  .string()
  .min(12, 'Use at least 12 characters.')
  .max(72, 'Use 72 characters or fewer.')

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required.').max(120),
  password: z.string().min(1, 'Password is required.').max(200),
})

export const forgotPasswordSchema = z.object({
  email: z.string().trim().min(1).max(120),
})

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(20).max(200),
  password: passwordSchema,
})

export const inviteUserSchema = z.object({
  email: emailSchema,
  fullName: z.string().trim().min(2, 'Enter the team member’s name.').max(100),
  role: z.enum(ROLES),
})

export const acceptInviteSchema = z.object({
  token: z.string().trim().min(20).max(200),
  fullName: z.string().trim().min(2, 'Enter your full name.').max(100),
  password: passwordSchema,
})

export const MOBILE_PLATFORMS = ['android', 'ios'] as const
export type MobilePlatform = (typeof MOBILE_PLATFORMS)[number]

export const mobileLoginSchema = z.object({
  email: z.string().trim().min(1, 'Email is required.').max(120),
  password: z.string().min(1, 'Password is required.').max(200),
  deviceName: z.string().trim().max(80).optional(),
  platform: z.enum(MOBILE_PLATFORMS).optional(),
})

export const mobileRefreshSchema = z.object({
  refreshToken: z.string().trim().min(20).max(300),
  deviceName: z.string().trim().max(80).optional(),
  platform: z.enum(MOBILE_PLATFORMS).optional(),
})

export const mobileLogoutSchema = z.object({
  refreshToken: z.string().trim().min(20).max(300).optional(),
  pushToken: z.string().trim().min(10).max(300).optional(),
})

export const mobileDeviceSchema = z.object({
  token: z.string().trim().min(10, 'Push token is required.').max(300),
  platform: z.enum(MOBILE_PLATFORMS),
  deviceName: z.string().trim().max(80).optional(),
  appVersion: z.string().trim().max(40).optional(),
})

export const mobileDeviceDeleteSchema = z.object({
  token: z.string().trim().min(10).max(300),
})

export const PUSH_CHANNEL_DEFAULT = 'default'
export const PUSH_CHANNEL_IMPORTANT = 'quote-alerts'
export const PUSH_VIBRATION_PATTERN: number[] = [0, 450, 200, 450, 200, 700]

export const AD_PLATFORMS = ['facebook', 'instagram', 'tiktok', 'linkedin'] as const
export type AdPlatform = (typeof AD_PLATFORMS)[number]
export const AD_PLATFORM_LABELS: Record<AdPlatform, string> = {
  facebook: 'Facebook Page',
  instagram: 'Instagram Business',
  tiktok: 'TikTok',
  linkedin: 'LinkedIn',
}

export const userUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  role: z.enum(ROLES).optional(),
  status: z.enum(['active', 'disabled']).optional(),
  canViewFinancials: z.boolean().optional(),
})

const moneySchema = z.number().int('Use a whole number of centavos.').min(0).max(9_000_000_000_000).nullable()

export const leadCreateSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter the contact’s full name.').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(120),
  phone: z.string().trim().min(7, 'Enter a valid phone number.').max(20),
  serviceId: z.enum(SERVICE_IDS),
  location: z.string().trim().min(2, 'Enter the project location.').max(120),
  message: z.string().trim().min(2, 'Add a short description of the requirement.').max(2000),
  estimatedValueCentavos: moneySchema.optional(),
  source: z.enum(LEAD_SOURCE_OPTIONS.map((option) => option.value) as [string, ...string[]]).optional(),
  assigneeId: objectIdSchema.nullable().optional(),
  nextFollowUpAt: optionalDateSchema,
})

export const leadUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(120).optional(),
  phone: z.string().trim().min(7).max(20).optional(),
  serviceId: z.enum(SERVICE_IDS).optional(),
  location: z.string().trim().min(2).max(120).optional(),
  message: z.string().trim().min(2).max(2000).optional(),
  status: z.enum(LEAD_STATUSES).optional(),
  assigneeId: objectIdSchema.nullable().optional(),
  nextFollowUpAt: optionalDateSchema,
  estimatedValueCentavos: moneySchema.optional(),
  lostReasonId: objectIdSchema.nullable().optional(),
  lostNote: z.string().trim().max(500).nullable().optional(),
  note: z.string().trim().max(500).optional(),
})

export const activityCreateSchema = z.object({
  type: z.enum(ACTIVITY_TYPES),
  body: z.string().trim().min(1, 'Add a note or outcome.').max(2000),
  outcome: z.string().trim().max(200).nullable().optional(),
  occurredAt: optionalDateSchema,
})

export const convertLeadSchema = z.object({
  projectTitle: z.string().trim().min(2).max(140).optional(),
  contractValueCentavos: moneySchema.optional(),
  estimatedValueCentavos: moneySchema.optional(),
  targetStartDate: optionalDateSchema,
  targetEndDate: optionalDateSchema,
  managerId: objectIdSchema.nullable().optional(),
  existingClientId: objectIdSchema.nullable().optional(),
})

export const clientUpdateSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  type: z.enum(['company', 'individual']).optional(),
  email: z.string().trim().email('Enter a valid email address.').max(120).nullable().optional().or(z.literal('')),
  phone: z.string().trim().max(40).nullable().optional(),
  address: z.string().trim().max(240).nullable().optional(),
  contacts: z
    .array(
      z.object({
        _id: objectIdSchema.optional(),
        name: z.string().trim().min(1).max(100),
        role: z.string().trim().max(80).optional(),
        email: z.string().trim().max(120).optional(),
        phone: z.string().trim().max(40).optional(),
      }),
    )
    .max(20)
    .optional(),
})

export const projectCreateSchema = z.object({
  title: z.string().trim().min(2).max(140),
  clientId: objectIdSchema,
  serviceIds: z.array(z.enum(SERVICE_IDS)).min(1),
  location: z.string().trim().min(2).max(160),
  stage: z.enum(PROJECT_STAGES).optional(),
  estimatedValueCentavos: moneySchema.optional(),
  contractValueCentavos: moneySchema.optional(),
  targetStartDate: optionalDateSchema,
  targetEndDate: optionalDateSchema,
  managerId: objectIdSchema.nullable().optional(),
})

export const projectUpdateSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  serviceIds: z.array(z.enum(SERVICE_IDS)).min(1).optional(),
  location: z.string().trim().min(2).max(160).optional(),
  stage: z.enum(PROJECT_STAGES).optional(),
  estimatedValueCentavos: moneySchema.optional(),
  contractValueCentavos: moneySchema.optional(),
  targetStartDate: optionalDateSchema,
  targetEndDate: optionalDateSchema,
  actualStartDate: optionalDateSchema,
  actualEndDate: optionalDateSchema,
  managerId: objectIdSchema.nullable().optional(),
  markProgressUpdate: z.boolean().optional(),
})

export const milestoneCreateSchema = z.object({
  title: z.string().trim().min(2).max(140),
  dueAt: optionalDateSchema,
  notes: z.string().trim().max(500).optional(),
})

export const milestoneUpdateSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  dueAt: optionalDateSchema,
  notes: z.string().trim().max(500).optional(),
  completed: z.boolean().optional(),
})

export const taskCreateSchema = z.object({
  title: z.string().trim().min(2, 'Enter a task title.').max(140),
  description: z.string().trim().max(1000).optional(),
  projectId: objectIdSchema.nullable().optional(),
  leadId: objectIdSchema.nullable().optional(),
  assigneeId: objectIdSchema.nullable().optional(),
  dueAt: optionalDateSchema,
  priority: z.enum(TASK_PRIORITIES).optional(),
})

export const taskUpdateSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  assigneeId: objectIdSchema.nullable().optional(),
  dueAt: optionalDateSchema,
  priority: z.enum(TASK_PRIORITIES).optional(),
  status: z.enum(TASK_STATUSES).optional(),
})

export const lossReasonCreateSchema = z.object({
  label: z.string().trim().min(2).max(100),
  sortOrder: z.number().int().min(0).max(999).optional(),
})

export const lossReasonUpdateSchema = z.object({
  label: z.string().trim().min(2).max(100).optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
})

export const settingsUpdateSchema = z
  .object({
    company: z
      .object({
        name: z.string().trim().min(2).max(140),
        email: z.string().trim().max(120),
        phone: z.string().trim().max(40),
        address: z.string().trim().max(240),
      })
      .partial()
      .optional(),
    targets: z
      .object({
        firstResponseMinutes: z.number().int().min(1).max(43200),
        staleLeadDays: z.number().int().min(1).max(365),
        projectUpdateStaleDays: z.number().int().min(1).max(365),
      })
      .partial()
      .optional(),
  })
  .refine((value) => Boolean(value.company || value.targets), {
    message: 'No settings changes were provided.',
  })

export const ANALYTICS_EVENT_NAMES = ['page_view', 'cta_click', 'quote_submit', 'outbound_click'] as const
export type AnalyticsEventName = (typeof ANALYTICS_EVENT_NAMES)[number]

const analyticsIdSchema = z
  .string()
  .trim()
  .min(8)
  .max(80)
  .regex(/^[A-Za-z0-9_-]+$/, 'Invalid analytics identifier.')

const analyticsShortText = z.string().trim().max(200).optional().default('')

export const analyticsEventSchema = z.object({
  name: z.enum(ANALYTICS_EVENT_NAMES),
  visitorId: analyticsIdSchema,
  sessionId: analyticsIdSchema,
  path: z.string().trim().min(1).max(200),
  label: z.string().trim().max(80).optional().default(''),
  referrerHost: z.string().trim().max(200).optional().default(''),
  referrerPath: analyticsShortText,
  utmSource: z.string().trim().max(120).optional().default(''),
  utmMedium: z.string().trim().max(120).optional().default(''),
  utmCampaign: z.string().trim().max(120).optional().default(''),
})

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

export function normalizePhone(value: string): string {
  return value.replace(/[^\d+]/g, '')
}

export function formatCentavos(centavos: number, options: { compact?: boolean } = {}): string {
  const pesos = centavos / 100
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: options.compact ? 1 : 2,
    notation: options.compact ? 'compact' : 'standard',
  }).format(pesos)
}
