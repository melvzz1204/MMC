import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  FolderKanban,
  Mail,
  MapPin,
  Paperclip,
  Phone,
  Plus,
  Upload,
  UserRound,
} from 'lucide-react'
import {
  ACTIVITY_TYPES,
  ACTIVITY_TYPE_LABELS,
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  PROJECT_STAGE_LABELS,
  type LeadStatus,
} from '@mmc/shared'
import { ApiError, apiFetch } from '../lib/api'
import { useAuth } from '../lib/auth'
import {
  centavosToPesosInput,
  formatCentavos,
  formatDate,
  formatDateTime,
  formatFileSize,
  fromDateTimeInput,
  parsePesosToCentavos,
  toDateTimeInput,
} from '../lib/format'
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Field,
  LoadingState,
  Modal,
  Notice,
  buttonClass,
} from '../components/ui'

const statusTone: Record<string, 'neutral' | 'blue' | 'gold' | 'green' | 'red' | 'navy'> = {
  new: 'blue',
  contacted: 'gold',
  qualified: 'navy',
  site_visit: 'navy',
  proposal_sent: 'gold',
  won: 'green',
  lost: 'red',
  archived: 'neutral',
}

export default function LeadDetailPage() {
  const { id = '' } = useParams()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { can, user } = useAuth()
  const [convertOpen, setConvertOpen] = useState(false)

  const detailQuery = useQuery({
    queryKey: ['lead', id],
    queryFn: () => apiFetch(`/leads/${id}`),
    enabled: Boolean(id),
  })
  const usersQuery = useQuery({ queryKey: ['users', 'options'], queryFn: () => apiFetch<any[]>('/users/options') })
  const reasonsQuery = useQuery({ queryKey: ['loss-reasons'], queryFn: () => apiFetch<any[]>('/loss-reasons') })

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ['lead', id] })
    queryClient.invalidateQueries({ queryKey: ['leads'] })
    queryClient.invalidateQueries({ queryKey: ['report'] })
  }

  if (detailQuery.isLoading) return <LoadingState label="Loading lead..." />
  if (detailQuery.isError || !detailQuery.data) {
    return (
      <div className="space-y-4">
        <Link to="/admin/leads" className="inline-flex items-center gap-2 text-sm font-semibold text-blue">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to leads
        </Link>
        <ErrorState
          message={detailQuery.error instanceof ApiError ? detailQuery.error.message : 'Could not load this lead.'}
          onRetry={() => detailQuery.refetch()}
        />
      </div>
    )
  }

  const detail = detailQuery.data
  const lead = detail.lead
  const users = usersQuery.data ?? []
  const reasons = reasonsQuery.data ?? []
  const finance = can('financials.view')
  const canAssign = user?.role === 'admin' || user?.role === 'manager'
  const canConvert = can('leads.convert') && !lead.convertedProjectId && lead.status !== 'archived'

  return (
    <div className="space-y-5">
      <Link to="/admin/leads" className="inline-flex items-center gap-2 text-sm font-semibold text-blue hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to leads
      </Link>

      <div className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5 shadow-card sm:p-6 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={statusTone[lead.status] ?? 'neutral'}>{lead.statusLabel}</Badge>
            <Badge tone="neutral">{lead.sourceLabel}</Badge>
            {!lead.firstContactedAt && <Badge tone="gold">Not yet contacted</Badge>}
          </div>
          <h1 className="mt-3 font-display text-4xl font-extrabold uppercase leading-none text-ink sm:text-5xl">
            {lead.fullName}
          </h1>
          <p className="mt-2 text-sm text-steel">
            {lead.serviceLabel} · {lead.location}
          </p>
          <p className="mt-1 text-xs text-steel">
            Created {formatDateTime(lead.createdAt)} · Ref {lead.publicId.slice(0, 8).toUpperCase()}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {lead.relatedProject && (
            <Link to={`/admin/projects/${lead.relatedProject.id}`} className={buttonClass('navy')}>
              <FolderKanban className="h-4 w-4" aria-hidden="true" />
              Open project {lead.relatedProject.code}
            </Link>
          )}
          {canConvert && (
            <Button onClick={() => setConvertOpen(true)}>
              <FolderKanban className="h-4 w-4" aria-hidden="true" />
              Convert to project
            </Button>
          )}
        </div>
      </div>

      {detail.duplicates.length > 0 && (
        <Notice tone="gold">
          <strong>Possible duplicate{detail.duplicates.length === 1 ? '' : 's'}:</strong>{' '}
          {detail.duplicates.map((duplicate: any, index: number) => (
            <span key={duplicate.id}>
              {index > 0 && ', '}
              <Link to={`/admin/leads/${duplicate.id}`} className="font-semibold underline underline-offset-2">
                {duplicate.fullName} ({LEAD_STATUS_LABELS[duplicate.status as LeadStatus] ?? duplicate.status})
              </Link>
            </span>
          ))}{' '}
          share this lead’s email or phone.
        </Notice>
      )}

      <div className="grid gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-8">
          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Enquiry details</h2>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-steel">Email</dt>
                <dd className="mt-1 flex items-center gap-2 text-sm">
                  <Mail className="h-4 w-4 shrink-0 text-blue" aria-hidden="true" />
                  <a href={`mailto:${lead.email}`} className="break-all font-medium text-ink hover:text-blue">
                    {lead.email}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-steel">Phone</dt>
                <dd className="mt-1 flex items-center gap-2 text-sm">
                  <Phone className="h-4 w-4 shrink-0 text-blue" aria-hidden="true" />
                  <a href={`tel:${lead.phone}`} className="font-medium text-ink hover:text-blue">
                    {lead.phone}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-steel">Project location</dt>
                <dd className="mt-1 flex items-start gap-2 text-sm">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue" aria-hidden="true" />
                  {lead.location}
                </dd>
              </div>
              <div>
                <dt className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-steel">Service area</dt>
                <dd className="mt-1 text-sm text-ink">{lead.serviceLabel}</dd>
              </div>
              <div>
                <dt className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-steel">Assignee</dt>
                <dd className="mt-1 flex items-center gap-2 text-sm">
                  <UserRound className="h-4 w-4 shrink-0 text-blue" aria-hidden="true" />
                  {lead.assigneeName ?? 'Unassigned'}
                </dd>
              </div>
              <div>
                <dt className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-steel">Next follow-up</dt>
                <dd className="mt-1 flex items-center gap-2 text-sm">
                  <CalendarClock className="h-4 w-4 shrink-0 text-blue" aria-hidden="true" />
                  <span className={lead.nextFollowUpAt && new Date(lead.nextFollowUpAt) < new Date() ? 'font-semibold text-red-700' : ''}>
                    {lead.nextFollowUpAt ? formatDateTime(lead.nextFollowUpAt) : 'Not set'}
                  </span>
                </dd>
              </div>
              {finance && (
                <div>
                  <dt className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-steel">Estimated value</dt>
                  <dd className="mt-1 text-sm font-semibold text-ink">
                    {lead.estimatedValueCentavos != null ? formatCentavos(lead.estimatedValueCentavos) : 'Not set'}
                  </dd>
                </div>
              )}
              {lead.status === 'lost' && (
                <div>
                  <dt className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-steel">Lost reason</dt>
                  <dd className="mt-1 text-sm font-medium text-ink">{lead.lostReasonLabel || 'Not specified'}</dd>
                </div>
              )}
            </dl>
            <div className="mt-5 rounded-lg border border-line bg-canvas/60 p-4">
              <p className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-steel">Requirement</p>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink">{lead.message}</p>
              {lead.lostNote && (
                <p className="mt-3 text-sm text-steel">
                  <strong className="text-ink">Lost note:</strong> {lead.lostNote}
                </p>
              )}
            </div>
            {(lead.utmSource || lead.utmMedium || lead.utmCampaign || lead.referrer || lead.landingPath) && (
              <div className="mt-4 flex flex-wrap gap-2 text-xs text-steel">
                {lead.utmSource && <Badge tone="neutral">utm_source: {lead.utmSource}</Badge>}
                {lead.utmMedium && <Badge tone="neutral">utm_medium: {lead.utmMedium}</Badge>}
                {lead.utmCampaign && <Badge tone="neutral">utm_campaign: {lead.utmCampaign}</Badge>}
                {lead.utmTerm && <Badge tone="neutral">utm_term: {lead.utmTerm}</Badge>}
                {lead.utmContent && <Badge tone="neutral">utm_content: {lead.utmContent}</Badge>}
                {lead.landingPath && <Badge tone="neutral">page: {lead.landingPath}</Badge>}
                {lead.referrer && <Badge tone="neutral">referrer: {lead.referrer.slice(0, 60)}</Badge>}
              </div>
            )}
          </Card>

          <ActivitySection leadId={id} activities={detail.activities} onChanged={refresh} canEdit={can('leads.edit')} />

          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Status history</h2>
            {detail.statusHistory.length === 0 ? (
              <p className="mt-3 text-sm text-steel">No status changes recorded.</p>
            ) : (
              <ol className="mt-4 space-y-3">
                {detail.statusHistory.map((entry: any) => (
                  <li key={entry.id} className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3 text-sm last:border-0 last:pb-0">
                    <div>
                      <p className="font-medium text-ink">
                        {entry.fromStatusLabel ? `${entry.fromStatusLabel} → ` : ''}
                        {entry.toStatusLabel}
                      </p>
                      <p className="text-xs text-steel">
                        {entry.changedByName} · {formatDateTime(entry.changedAt)}
                        {entry.note ? ` · ${entry.note}` : ''}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="space-y-5 xl:col-span-4">
          {can('leads.edit') ? (
            <LeadUpdateForm
              key={`${lead.id}-${lead.updatedAt}`}
              lead={lead}
              users={users}
              reasons={reasons}
              canAssign={canAssign}
              finance={finance}
              onSaved={refresh}
            />
          ) : (
            <Notice tone="blue">Your role has read-only access to leads.</Notice>
          )}

          <LeadTasksSection
            leadId={id}
            tasks={detail.tasks}
            users={users}
            canEdit={can('tasks.edit')}
            onChanged={refresh}
          />

          <LeadFilesSection leadId={id} files={detail.files} canUpload={can('files.upload')} onChanged={refresh} />
        </div>
      </div>

      {lead.convertedClientId && (
        <Card className="p-5 sm:p-6">
          <p className="text-sm text-steel">
            This lead is linked to client{' '}
            <Link to={`/admin/clients/${lead.convertedClientId}`} className="font-semibold text-blue hover:underline">
              view client record
            </Link>
            {lead.relatedProject && (
              <>
                {' '}and project{' '}
                <Link to={`/admin/projects/${lead.relatedProject.id}`} className="font-semibold text-blue hover:underline">
                  {lead.relatedProject.code} · {lead.relatedProject.title}
                </Link>
                {' '}({PROJECT_STAGE_LABELS[lead.relatedProject.stage as keyof typeof PROJECT_STAGE_LABELS] ?? lead.relatedProject.stage})
              </>
            )}
            .
          </p>
        </Card>
      )}

      {convertOpen && (
        <ConvertLeadModal
          lead={lead}
          users={users}
          finance={finance}
          onClose={() => setConvertOpen(false)}
          onConverted={(projectId) => {
            refresh()
            setConvertOpen(false)
            if (projectId) navigate(`/admin/projects/${projectId}`)
          }}
        />
      )}
    </div>
  )
}

function LeadUpdateForm({
  lead,
  users,
  reasons,
  canAssign,
  finance,
  onSaved,
}: {
  lead: any
  users: any[]
  reasons: any[]
  canAssign: boolean
  finance: boolean
  onSaved: () => void
}) {
  const { user } = useAuth()
  const [status, setStatus] = useState<string>(lead.status)
  const [assigneeId, setAssigneeId] = useState<string>(lead.assigneeId ?? '')
  const [nextFollowUpAt, setNextFollowUpAt] = useState<string>(toDateTimeInput(lead.nextFollowUpAt))
  const [estimatedValue, setEstimatedValue] = useState<string>(centavosToPesosInput(lead.estimatedValueCentavos))
  const [lostReasonId, setLostReasonId] = useState<string>(lead.lostReasonId ?? '')
  const [lostNote, setLostNote] = useState<string>(lead.lostNote ?? '')
  const [changeNote, setChangeNote] = useState('')
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const isStaff = user?.role === 'staff'
  const lockedStatus = Boolean(lead.convertedProjectId)
  const allowedStatuses = isStaff
    ? LEAD_STATUSES.filter((item) => !['won', 'lost', 'archived'].includes(item))
    : LEAD_STATUSES

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setFieldErrors({})
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        nextFollowUpAt: fromDateTimeInput(nextFollowUpAt),
      }
      if (!lockedStatus && status !== lead.status) payload.status = status
      if (canAssign && assigneeId !== (lead.assigneeId ?? '')) payload.assigneeId = assigneeId || null
      if (finance && estimatedValue.trim() !== '') {
        try {
          payload.estimatedValueCentavos = parsePesosToCentavos(estimatedValue)
        } catch {
          setFieldErrors({ estimatedValueCentavos: 'Enter a valid non-negative amount.' })
          setSaving(false)
          return
        }
      } else if (finance && estimatedValue.trim() === '' && lead.estimatedValueCentavos != null) {
        payload.estimatedValueCentavos = null
      }
      if (!lockedStatus && status === 'lost') {
        if (!lostReasonId) {
          setFieldErrors({ lostReasonId: 'Choose a reason for marking this lead lost.' })
          setSaving(false)
          return
        }
        payload.lostReasonId = lostReasonId
        payload.lostNote = lostNote.trim() || null
      }
      if (changeNote.trim()) payload.note = changeNote.trim()
      await apiFetch(`/leads/${lead.id}`, { method: 'PATCH', body: payload })
      setChangeNote('')
      onSaved()
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.message)
        setFieldErrors(caught.fields)
      } else {
        setError('Could not update the lead.')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Update lead</h2>
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        {error && <Notice tone="red">{error}</Notice>}
        {lockedStatus && <Notice tone="blue">This lead is already linked to a project, so its status stays Won.</Notice>}
        <Field id="update-status" label="Status" error={fieldErrors.status}>
          <select
            id="update-status"
            className="dash-input"
            value={status}
            disabled={lockedStatus}
            onChange={(event) => setStatus(event.target.value)}
          >
            {allowedStatuses.map((item) => (
              <option key={item} value={item}>
                {LEAD_STATUS_LABELS[item]}
              </option>
            ))}
          </select>
        </Field>
        {!lockedStatus && status === 'lost' && (
          <>
            <Field id="update-lost-reason" label="Lost reason" error={fieldErrors.lostReasonId} required>
              <select
                id="update-lost-reason"
                className="dash-input"
                value={lostReasonId}
                onChange={(event) => setLostReasonId(event.target.value)}
              >
                <option value="">Select a reason</option>
                {reasons.map((reason) => (
                  <option key={reason.id} value={reason.id}>
                    {reason.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="update-lost-note" label="Lost note" error={fieldErrors.lostNote}>
              <textarea
                id="update-lost-note"
                rows={2}
                className="dash-input"
                value={lostNote}
                onChange={(event) => setLostNote(event.target.value)}
                placeholder="Optional context for the loss"
              />
            </Field>
          </>
        )}
        {canAssign && (
          <Field id="update-assignee" label="Assignee" error={fieldErrors.assigneeId}>
            <select
              id="update-assignee"
              className="dash-input"
              value={assigneeId}
              onChange={(event) => setAssigneeId(event.target.value)}
            >
              <option value="">Unassigned</option>
              {users.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.fullName} ({item.role})
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field id="update-followup" label="Next follow-up" error={fieldErrors.nextFollowUpAt}>
          <input
            id="update-followup"
            type="datetime-local"
            className="dash-input"
            value={nextFollowUpAt}
            onChange={(event) => setNextFollowUpAt(event.target.value)}
          />
        </Field>
        {finance && (
          <Field id="update-estimated" label="Estimated value (PHP)" error={fieldErrors.estimatedValueCentavos}>
            <input
              id="update-estimated"
              inputMode="decimal"
              className="dash-input"
              value={estimatedValue}
              onChange={(event) => setEstimatedValue(event.target.value)}
              placeholder="0.00"
            />
          </Field>
        )}
        <Field id="update-note" label="Status change note" error={fieldErrors.note} hint="Recorded in status history.">
          <input
            id="update-note"
            className="dash-input"
            value={changeNote}
            onChange={(event) => setChangeNote(event.target.value)}
            placeholder="Optional"
          />
        </Field>
        <Button type="submit" disabled={saving} className="w-full">
          {saving ? 'Saving...' : 'Save changes'}
        </Button>
      </form>
    </Card>
  )
}

function ActivitySection({
  leadId,
  activities,
  canEdit,
  onChanged,
}: {
  leadId: string
  activities: any[]
  canEdit: boolean
  onChanged: () => void
}) {
  const [type, setType] = useState('call')
  const [body, setBody] = useState('')
  const [outcome, setOutcome] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!body.trim()) {
      setError('Add a note or outcome for this activity.')
      return
    }
    setSaving(true)
    try {
      await apiFetch(`/leads/${leadId}/activities`, {
        method: 'POST',
        body: { type, body: body.trim(), outcome: outcome.trim() || undefined },
      })
      setBody('')
      setOutcome('')
      onChanged()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not log the activity.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Activity timeline</h2>
      <p className="mt-1 text-sm text-steel">
        Log calls, emails, meetings, and site visits. The first contact logs the first-response time and moves a New
        lead to Contacted.
      </p>
      {canEdit && (
        <form onSubmit={submit} className="mt-4 space-y-3 rounded-lg border border-line bg-canvas/50 p-4">
          {error && <Notice tone="red">{error}</Notice>}
          <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
            <Field id="activity-type" label="Activity type">
              <select id="activity-type" className="dash-input" value={type} onChange={(event) => setType(event.target.value)}>
                {ACTIVITY_TYPES.map((item) => (
                  <option key={item} value={item}>
                    {ACTIVITY_TYPE_LABELS[item]}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="activity-outcome" label="Outcome">
              <input
                id="activity-outcome"
                className="dash-input"
                value={outcome}
                onChange={(event) => setOutcome(event.target.value)}
                placeholder="Optional, e.g. Interested, needs estimate"
              />
            </Field>
          </div>
          <Field id="activity-body" label="Notes" required>
            <textarea
              id="activity-body"
              rows={2}
              className="dash-input"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="What happened?"
            />
          </Field>
          <Button type="submit" disabled={saving}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {saving ? 'Logging...' : 'Log activity'}
          </Button>
        </form>
      )}
      {activities.length === 0 ? (
        <p className="mt-5 text-sm text-steel">No activity has been logged yet.</p>
      ) : (
        <ol className="mt-5 space-y-4">
          {activities.map((activity: any) => (
            <li key={activity.id} className="flex gap-3">
              <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-blue/10 text-blue">
                {activity.type === 'email' ? (
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                ) : activity.type === 'call' ? (
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="blue">{activity.typeLabel}</Badge>
                  <span className="text-xs text-steel">
                    {activity.actorName} · {formatDateTime(activity.occurredAt)}
                  </span>
                </div>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink">{activity.body}</p>
                {activity.outcome && <p className="mt-1 text-xs text-steel">Outcome: {activity.outcome}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

function LeadTasksSection({
  leadId,
  tasks,
  users,
  canEdit,
  onChanged,
}: {
  leadId: string
  tasks: any[]
  users: any[]
  canEdit: boolean
  onChanged: () => void
}) {
  const [title, setTitle] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [assigneeId, setAssigneeId] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function addTask(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (title.trim().length < 2) {
      setError('Enter a task title.')
      return
    }
    setSaving(true)
    try {
      await apiFetch('/tasks', {
        method: 'POST',
        body: {
          title: title.trim(),
          leadId,
          ...(dueAt ? { dueAt: new Date(dueAt).toISOString() } : {}),
          ...(assigneeId ? { assigneeId } : {}),
        },
      })
      setTitle('')
      setDueAt('')
      setAssigneeId('')
      onChanged()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not add the task.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleTask(task: any) {
    const nextStatus = task.status === 'done' ? 'open' : 'done'
    try {
      await apiFetch(`/tasks/${task.id}`, { method: 'PATCH', body: { status: nextStatus } })
      onChanged()
    } catch {
      setError('Could not update the task.')
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Follow-up tasks</h2>
      {error && <div className="mt-3"><Notice tone="red">{error}</Notice></div>}
      {tasks.length === 0 ? (
        <p className="mt-3 text-sm text-steel">No tasks linked to this lead.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {tasks.map((task: any) => (
            <li key={task.id} className="flex items-start gap-2.5 rounded-lg border border-line p-3">
              <button
                type="button"
                onClick={() => toggleTask(task)}
                disabled={!canEdit || task.status === 'cancelled'}
                aria-label={task.status === 'done' ? `Reopen task ${task.title}` : `Mark task ${task.title} done`}
                className="mt-0.5 text-blue disabled:opacity-50"
              >
                <CheckCircle2 className={task.status === 'done' ? 'h-4 w-4 text-emerald-600' : 'h-4 w-4 text-steel'} aria-hidden="true" />
              </button>
              <div className="min-w-0 flex-1">
                <p className={task.status === 'done' ? 'text-sm text-steel line-through' : 'text-sm font-medium text-ink'}>
                  {task.title}
                </p>
                <p className="mt-0.5 text-xs text-steel">
                  {task.assigneeName ?? 'Unassigned'}
                  {task.dueAt ? ` · ${formatDate(task.dueAt)}` : ''}
                  {task.isOverdue ? ' · Overdue' : ''}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <form onSubmit={addTask} className="mt-4 space-y-2.5 border-t border-line pt-4">
          <Field id="lead-task-title" label="New task" required>
            <input id="lead-task-title" className="dash-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Prepare site visit" />
          </Field>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Field id="lead-task-due" label="Due">
              <input id="lead-task-due" type="datetime-local" className="dash-input" value={dueAt} onChange={(event) => setDueAt(event.target.value)} />
            </Field>
            <Field id="lead-task-assignee" label="Assignee">
              <select id="lead-task-assignee" className="dash-input" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
                <option value="">Me</option>
                {users.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.fullName}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Button type="submit" variant="outline" disabled={saving} className="w-full">
            {saving ? 'Adding...' : 'Add task'}
          </Button>
        </form>
      )}
    </Card>
  )
}

function LeadFilesSection({
  leadId,
  files,
  canUpload,
  onChanged,
}: {
  leadId: string
  files: any[]
  canUpload: boolean
  onChanged: () => void
}) {
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const form = event.currentTarget
    const fileInput = form.elements.namedItem('file') as HTMLInputElement | null
    if (!fileInput?.files?.[0]) {
      setError('Choose a file to upload.')
      return
    }
    const data = new FormData()
    data.append('entityType', 'lead')
    data.append('entityId', leadId)
    data.append('file', fileInput.files[0])
    setUploading(true)
    try {
      await apiFetch('/files', { method: 'POST', body: data, isForm: true })
      form.reset()
      onChanged()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not upload the file.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase leading-none text-ink">
        <Paperclip className="h-5 w-5 text-blue" aria-hidden="true" /> Files
      </h2>
      {error && <div className="mt-3"><Notice tone="red">{error}</Notice></div>}
      {files.length === 0 ? (
        <p className="mt-3 text-sm text-steel">No files attached.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {files.map((file: any) => (
            <li key={file.id} className="flex items-start gap-2.5 rounded-lg border border-line p-3 text-sm">
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-blue" aria-hidden="true" />
              <div className="min-w-0">
                <a
                  href={`/api/admin/files/${file.id}/content?inline=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-all font-medium text-ink hover:text-blue hover:underline"
                >
                  {file.originalName}
                </a>
                <p className="text-xs text-steel">
                  {formatFileSize(file.size)} · {file.uploaderName} · {formatDate(file.createdAt)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {canUpload && (
        <form onSubmit={handleUpload} className="mt-4 space-y-2.5 border-t border-line pt-4">
          <label htmlFor="lead-file" className="block text-[0.68rem] font-bold uppercase tracking-[0.12em] text-ink">
            Upload a file
          </label>
          <input id="lead-file" name="file" type="file" className="block w-full text-xs text-steel file:mr-3 file:rounded-md file:border-0 file:bg-ink file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white" />
          <p className="text-xs text-steel">Images, PDF, Office docs, CSV, TXT, or ZIP. Up to 10 MB.</p>
          <Button type="submit" variant="outline" disabled={uploading} className="w-full">
            <Upload className="h-4 w-4" aria-hidden="true" />
            {uploading ? 'Uploading...' : 'Upload file'}
          </Button>
        </form>
      )}
    </Card>
  )
}

function ConvertLeadModal({
  lead,
  users,
  finance,
  onClose,
  onConverted,
}: {
  lead: any
  users: any[]
  finance: boolean
  onClose: () => void
  onConverted: (projectId: string) => void
}) {
  const [projectTitle, setProjectTitle] = useState(`${lead.serviceLabel} - ${lead.location}`.slice(0, 140))
  const [existingClientId, setExistingClientId] = useState('')
  const [contractValue, setContractValue] = useState(centavosToPesosInput(lead.estimatedValueCentavos))
  const [managerId, setManagerId] = useState(lead.assigneeId ?? '')
  const [targetStartDate, setTargetStartDate] = useState('')
  const [targetEndDate, setTargetEndDate] = useState('')
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  const clientsQuery = useQuery({
    queryKey: ['clients', 'convert-options'],
    queryFn: () => apiFetch('/clients?limit=100'),
  })

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setFieldErrors({})
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        projectTitle: projectTitle.trim(),
        ...(existingClientId ? { existingClientId } : {}),
        ...(managerId ? { managerId } : {}),
        ...(targetStartDate ? { targetStartDate: new Date(`${targetStartDate}T00:00:00+08:00`).toISOString() } : {}),
        ...(targetEndDate ? { targetEndDate: new Date(`${targetEndDate}T00:00:00+08:00`).toISOString() } : {}),
      }
      if (finance && contractValue.trim()) {
        try {
          payload.contractValueCentavos = parsePesosToCentavos(contractValue)
        } catch {
          setFieldErrors({ contractValueCentavos: 'Enter a valid non-negative amount.' })
          setSaving(false)
          return
        }
      }
      const data = await apiFetch(`/leads/${lead.id}/convert`, { method: 'POST', body: payload })
      onConverted(data.project?.id ?? '')
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.message)
        setFieldErrors(caught.fields)
      } else {
        setError('Could not convert this lead.')
      }
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Convert to project"
      description="This marks the lead Won, creates or links the client, and opens a project record. Running it twice will not create duplicates."
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Notice tone="red">{error}</Notice>}
        <Field id="convert-title" label="Project title" error={fieldErrors.projectTitle} required>
          <input id="convert-title" className="dash-input" value={projectTitle} onChange={(event) => setProjectTitle(event.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="convert-client" label="Client record" error={fieldErrors.existingClientId} hint="Leave blank to create a new client from this lead.">
            <select id="convert-client" className="dash-input" value={existingClientId} onChange={(event) => setExistingClientId(event.target.value)}>
              <option value="">Create new client from lead</option>
              {(clientsQuery.data?.items ?? []).map((client: any) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </select>
          </Field>
          <Field id="convert-manager" label="Project manager" error={fieldErrors.managerId}>
            <select id="convert-manager" className="dash-input" value={managerId} onChange={(event) => setManagerId(event.target.value)}>
              <option value="">Assign to me</option>
              {users.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.fullName}
                </option>
              ))}
            </select>
          </Field>
          {finance && (
            <Field id="convert-contract" label="Contract value (PHP)" error={fieldErrors.contractValueCentavos} hint="Optional signed value.">
              <input id="convert-contract" inputMode="decimal" className="dash-input" value={contractValue} onChange={(event) => setContractValue(event.target.value)} placeholder="0.00" />
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field id="convert-start" label="Target start" error={fieldErrors.targetStartDate}>
              <input id="convert-start" type="date" className="dash-input" value={targetStartDate} onChange={(event) => setTargetStartDate(event.target.value)} />
            </Field>
            <Field id="convert-end" label="Target end" error={fieldErrors.targetEndDate}>
              <input id="convert-end" type="date" className="dash-input" value={targetEndDate} onChange={(event) => setTargetEndDate(event.target.value)} />
            </Field>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button variant="ghost" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Converting...' : 'Convert and open project'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
