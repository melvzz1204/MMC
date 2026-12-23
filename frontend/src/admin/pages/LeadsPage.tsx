import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, Clock, Plus, Search, X } from 'lucide-react'
import {
  LEAD_SOURCE_OPTIONS,
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  SERVICE_CATALOG,
  type LeadStatus,
} from '@mmc/shared'
import { ApiError, apiFetch } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatCentavos, formatDate, formatDateTime } from '../lib/format'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  Modal,
  Notice,
  PageHeader,
  cn,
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

export default function LeadsPage() {
  const { can } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [view, setView] = useState<'board' | 'list'>('board')
  const [createOpen, setCreateOpen] = useState(false)

  const params = new URLSearchParams(searchParams)
  params.set('limit', '100')
  const queryString = params.toString()

  const leadsQuery = useQuery({
    queryKey: ['leads', queryString],
    queryFn: () => apiFetch(`/leads?${queryString}`),
  })
  const usersQuery = useQuery({
    queryKey: ['users', 'options'],
    queryFn: () => apiFetch<any[]>('/users/options'),
  })

  const search = searchParams.get('search') ?? ''
  const status = searchParams.get('status') ?? ''
  const serviceId = searchParams.get('serviceId') ?? ''
  const assigneeId = searchParams.get('assigneeId') ?? ''
  const uncontacted = searchParams.get('uncontacted') === '1'
  const followUp = searchParams.get('followUp') ?? ''
  const open = searchParams.get('open') === '1'
  const hasFilters = Boolean(search || status || serviceId || assigneeId || uncontacted || followUp || open)

  function setParam(name: string, value: string) {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(name, value)
    else next.delete(name)
    setSearchParams(next, { replace: true })
  }

  function clearFilters() {
    setSearchParams(new URLSearchParams(), { replace: true })
  }

  const leads: any[] = leadsQuery.data?.items ?? []
  const total: number = leadsQuery.data?.pagination?.total ?? 0
  const users: any[] = usersQuery.data ?? []

  const followUpLabel =
    followUp === 'overdue'
      ? 'Follow-up overdue'
      : followUp === 'none'
        ? 'No next follow-up'
        : followUp === 'upcoming'
          ? 'Follow-up upcoming'
          : ''

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Lead pipeline"
        title="Leads and follow-ups."
        description="Website quote requests and manual leads move from first contact to a won project."
        actions={
          can('leads.edit') ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              New lead
            </Button>
          ) : null
        }
      />

      <Card className="p-4">
        <div className="flex flex-col gap-3">
          <form
            className="flex w-full gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              const value = String(new FormData(event.currentTarget).get('search') ?? '').trim()
              setParam('search', value)
            }}
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-steel" aria-hidden="true" />
              <input
                key={search}
                name="search"
                defaultValue={search}
                className="dash-input pl-9"
                placeholder="Search name, email, phone, location, or reference"
                aria-label="Search leads"
              />
            </div>
            <Button type="submit" variant="outline">
              Search
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by status"
              className="dash-input w-auto min-w-[10.5rem]"
              value={status}
              onChange={(event) => setParam('status', event.target.value)}
            >
              <option value="">All statuses</option>
              {LEAD_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {LEAD_STATUS_LABELS[item]}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by service"
              className="dash-input w-auto min-w-[11rem]"
              value={serviceId}
              onChange={(event) => setParam('serviceId', event.target.value)}
            >
              <option value="">All services</option>
              {SERVICE_CATALOG.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.title}
                </option>
              ))}
              <option value="not-sure">Not sure yet</option>
            </select>
            <select
              aria-label="Filter by assignee"
              className="dash-input w-auto min-w-[10.5rem]"
              value={assigneeId}
              onChange={(event) => setParam('assigneeId', event.target.value)}
            >
              <option value="">All assignees</option>
              <option value="me">Assigned to me</option>
              <option value="unassigned">Unassigned</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.fullName}
                </option>
              ))}
            </select>
            <div className="ml-auto flex w-44 rounded-lg border border-line bg-canvas p-1">
              {(['board', 'list'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={view === mode}
                  onClick={() => setView(mode)}
                  className={cn(
                    'min-h-8 flex-1 rounded-md px-3 text-xs font-bold uppercase tracking-[0.1em] transition-colors',
                    view === mode ? 'bg-white text-ink shadow-sm' : 'text-steel hover:text-ink',
                  )}
                >
                  {mode === 'board' ? 'Board' : 'List'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {(hasFilters || uncontacted) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <span className="text-[0.65rem] font-bold uppercase tracking-[0.12em] text-steel">Active filters</span>
            {search && <FilterChip label={`Search: ${search}`} onClear={() => setParam('search', '')} />}
            {status && <FilterChip label={`Status: ${LEAD_STATUS_LABELS[status as LeadStatus] ?? status}`} onClear={() => setParam('status', '')} />}
            {serviceId && (
              <FilterChip
                label={`Service: ${SERVICE_CATALOG.find((service) => service.id === serviceId)?.title ?? serviceId}`}
                onClear={() => setParam('serviceId', '')}
              />
            )}
            {assigneeId && (
              <FilterChip
                label={`Assignee: ${assigneeId === 'me' ? 'Me' : assigneeId === 'unassigned' ? 'Unassigned' : users.find((user) => user.id === assigneeId)?.fullName ?? 'Selected'}`}
                onClear={() => setParam('assigneeId', '')}
              />
            )}
            {uncontacted && <FilterChip label="Not yet contacted" onClear={() => setParam('uncontacted', '')} />}
            {followUp && <FilterChip label={followUpLabel || followUp} onClear={() => setParam('followUp', '')} />}
            {open && <FilterChip label="Open leads only" onClear={() => setParam('open', '')} />}
            <button type="button" onClick={clearFilters} className="ml-auto text-xs font-semibold text-blue hover:underline">
              Clear all
            </button>
          </div>
        )}
      </Card>

      {leadsQuery.isLoading ? (
        <LoadingState label="Loading leads..." />
      ) : leadsQuery.isError ? (
        <ErrorState
          message={leadsQuery.error instanceof ApiError ? leadsQuery.error.message : 'Could not load leads.'}
          onRetry={() => leadsQuery.refetch()}
        />
      ) : leads.length === 0 ? (
        <EmptyState
          title="No leads match these filters"
          description={
            hasFilters
              ? 'Clear a filter or search for something else to see more leads.'
              : 'New website quote requests will appear here as soon as they are submitted.'
          }
          action={
            hasFilters ? (
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : can('leads.edit') ? (
              <Button onClick={() => setCreateOpen(true)}>Add the first lead</Button>
            ) : undefined
          }
        />
      ) : view === 'board' ? (
        <div className="space-y-2">
          <p className="text-xs text-steel">
            Showing {leads.length} of {total} matching lead{total === 1 ? '' : 's'}. Scroll sideways to move through
            all stages.
          </p>
          <div className="flex gap-3 overflow-x-auto pb-3">
            {LEAD_STATUSES.map((columnStatus) => {
              const columnLeads = leads.filter((lead) => lead.status === columnStatus)
              return (
                <section
                  key={columnStatus}
                  aria-label={`${LEAD_STATUS_LABELS[columnStatus]} leads`}
                  className="flex w-[17.5rem] shrink-0 flex-col rounded-xl border border-line bg-canvas/70"
                >
                  <header className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-3">
                    <h2 className="font-display text-lg font-bold uppercase leading-none text-ink">
                      {LEAD_STATUS_LABELS[columnStatus]}
                    </h2>
                    <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-steel">{columnLeads.length}</span>
                  </header>
                  <div className="flex flex-1 flex-col gap-2 p-2.5">
                    {columnLeads.length === 0 ? (
                      <p className="px-1 py-4 text-center text-xs text-steel/70">No leads here</p>
                    ) : (
                      columnLeads.map((lead) => <LeadCard key={lead.id} lead={lead} />)
                    )}
                  </div>
                </section>
              )
            })}
          </div>
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Lead</th>
                  <th>Service</th>
                  <th>Status</th>
                  <th>Assignee</th>
                  <th>Next follow-up</th>
                  <th>Source</th>
                  <th>Created</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead.id}>
                    <td>
                      <Link to={`/admin/leads/${lead.id}`} className="font-semibold text-ink hover:text-blue">
                        {lead.fullName}
                      </Link>
                      <p className="mt-0.5 text-xs text-steel">{lead.location}</p>
                    </td>
                    <td>{lead.serviceLabel}</td>
                    <td>
                      <Badge tone={statusTone[lead.status] ?? 'neutral'}>{lead.statusLabel}</Badge>
                    </td>
                    <td>{lead.assigneeName ?? <span className="text-steel">Unassigned</span>}</td>
                    <td>
                      {lead.nextFollowUpAt ? (
                        <span className={new Date(lead.nextFollowUpAt) < new Date() ? 'font-semibold text-red-700' : ''}>
                          {formatDateTime(lead.nextFollowUpAt)}
                        </span>
                      ) : (
                        <span className="text-steel">Not set</span>
                      )}
                    </td>
                    <td>{lead.sourceLabel}</td>
                    <td>{formatDate(lead.createdAt)}</td>
                    <td>
                      <Link
                        to={`/admin/leads/${lead.id}`}
                        aria-label={`Open lead ${lead.fullName}`}
                        className="grid h-9 w-9 place-items-center rounded-lg border border-line text-steel hover:border-blue/40 hover:text-blue"
                      >
                        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <CreateLeadModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        users={users}
        onCreated={(id) => {
          queryClient.invalidateQueries({ queryKey: ['leads'] })
          queryClient.invalidateQueries({ queryKey: ['report'] })
          setCreateOpen(false)
          navigate(`/admin/leads/${id}`)
        }}
      />
    </div>
  )
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-blue/20 bg-blue/5 px-2.5 py-1 text-[0.68rem] font-semibold text-blue-deep">
      {label}
      <button type="button" onClick={onClear} aria-label={`Remove filter ${label}`} className="rounded-full p-0.5 hover:bg-blue/15">
        <X className="h-3 w-3" aria-hidden="true" />
      </button>
    </span>
  )
}

function LeadCard({ lead }: { lead: any }) {
  const overdue = lead.nextFollowUpAt && new Date(lead.nextFollowUpAt) < new Date()
  const uncontacted = !lead.firstContactedAt
  return (
    <Link
      to={`/admin/leads/${lead.id}`}
      className={cn(
        'group block rounded-lg border bg-white p-3.5 shadow-sm transition hover:border-blue/35 hover:shadow-card',
        overdue ? 'border-gold/70' : 'border-line',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold leading-snug text-ink group-hover:text-blue">{lead.fullName}</p>
        {uncontacted && <Badge tone="gold">New</Badge>}
      </div>
      <p className="mt-1 text-xs leading-relaxed text-steel">{lead.serviceLabel}</p>
      <p className="mt-1 truncate text-xs text-steel">{lead.location}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-line pt-2.5 text-[0.68rem] text-steel">
        <span>{lead.assigneeName ?? 'Unassigned'}</span>
        {lead.nextFollowUpAt && (
          <span className={cn('inline-flex items-center gap-1', overdue ? 'font-semibold text-red-700' : '')}>
            <Clock className="h-3 w-3" aria-hidden="true" />
            {formatDateTime(lead.nextFollowUpAt)}
          </span>
        )}
        {lead.estimatedValueCentavos != null && (
          <span className="ml-auto font-semibold text-ink">{formatCentavos(lead.estimatedValueCentavos, { compact: true })}</span>
        )}
      </div>
    </Link>
  )
}

function CreateLeadModal({
  open,
  onClose,
  users,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  users: any[]
  onCreated: (id: string) => void
}) {
  const { can, user } = useAuth()
  const finance = can('financials.view')
  const canAssign = user?.role === 'admin' || user?.role === 'manager'
  const [values, setValues] = useState({
    fullName: '',
    email: '',
    phone: '',
    serviceId: '',
    location: '',
    message: '',
    source: 'walk_in',
    assigneeId: '',
    nextFollowUpAt: '',
    estimatedValue: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')

  const mutation = useMutation({
    mutationFn: (payload: any) => apiFetch('/leads', { method: 'POST', body: payload }),
    onSuccess: (data) => {
      setValues({
        fullName: '',
        email: '',
        phone: '',
        serviceId: '',
        location: '',
        message: '',
        source: 'walk_in',
        assigneeId: '',
        nextFollowUpAt: '',
        estimatedValue: '',
      })
      setErrors({})
      setFormError('')
      onCreated(data.id)
    },
    onError: (caught: any) => {
      if (caught instanceof ApiError) {
        setErrors(caught.fields)
        setFormError(caught.message)
      } else {
        setFormError('Could not create the lead.')
      }
    },
  })

  function update(field: keyof typeof values, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }))
    setErrors((previous) => {
      if (!previous[field]) return previous
      const next = { ...previous }
      delete next[field]
      return next
    })
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError('')
    let estimatedValueCentavos: number | null = null
    if (finance && values.estimatedValue.trim()) {
      const amount = Number(values.estimatedValue.replace(/[₱,\s]/g, ''))
      if (!Number.isFinite(amount) || amount < 0) {
        setErrors((previous) => ({ ...previous, estimatedValueCentavos: 'Enter a valid non-negative amount.' }))
        return
      }
      estimatedValueCentavos = Math.round(amount * 100)
    }
    mutation.mutate({
      fullName: values.fullName.trim(),
      email: values.email.trim(),
      phone: values.phone.trim(),
      serviceId: values.serviceId,
      location: values.location.trim(),
      message: values.message.trim(),
      source: values.source,
      ...(finance ? { estimatedValueCentavos } : {}),
      ...(canAssign && values.assigneeId ? { assigneeId: values.assigneeId } : {}),
      ...(values.nextFollowUpAt ? { nextFollowUpAt: new Date(values.nextFollowUpAt).toISOString() } : {}),
    })
  }

  const servicesForSelect = SERVICE_CATALOG.map((service) => ({ id: service.id, label: service.title }))

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a lead"
      description="Use this for phone, walk-in, referral, or email inquiries that did not come through the website form."
      size="lg"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError && <Notice tone="red">{formError}</Notice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="lead-fullName" label="Full name" error={errors.fullName} required>
            <input id="lead-fullName" className="dash-input" value={values.fullName} onChange={(event) => update('fullName', event.target.value)} />
          </Field>
          <Field id="lead-email" label="Email" error={errors.email} required>
            <input id="lead-email" type="email" className="dash-input" value={values.email} onChange={(event) => update('email', event.target.value)} />
          </Field>
          <Field id="lead-phone" label="Phone" error={errors.phone} required>
            <input id="lead-phone" type="tel" className="dash-input" value={values.phone} onChange={(event) => update('phone', event.target.value)} />
          </Field>
          <Field id="lead-service" label="Service needed" error={errors.serviceId} required>
            <select id="lead-service" className="dash-input" value={values.serviceId} onChange={(event) => update('serviceId', event.target.value)}>
              <option value="">Select a service</option>
              {servicesForSelect.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.label}
                </option>
              ))}
              <option value="not-sure">Not sure yet</option>
            </select>
          </Field>
          <Field id="lead-location" label="Project location" error={errors.location} required className="sm:col-span-2">
            <input id="lead-location" className="dash-input" value={values.location} onChange={(event) => update('location', event.target.value)} />
          </Field>
          <Field id="lead-source" label="Source / how they found us" error={errors.source}>
            <select id="lead-source" className="dash-input" value={values.source} onChange={(event) => update('source', event.target.value)}>
              {LEAD_SOURCE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          {canAssign ? (
            <Field id="lead-assignee" label="Assignee" error={errors.assigneeId}>
              <select id="lead-assignee" className="dash-input" value={values.assigneeId} onChange={(event) => update('assigneeId', event.target.value)}>
                <option value="">Assign to me</option>
                {users.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.fullName} ({item.email})
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <Field id="lead-assignee-readonly" label="Assignee">
              <input id="lead-assignee-readonly" className="dash-input bg-canvas" value="Assigned to me" readOnly />
            </Field>
          )}
          <Field id="lead-next" label="Next follow-up" error={errors.nextFollowUpAt}>
            <input id="lead-next" type="datetime-local" className="dash-input" value={values.nextFollowUpAt} onChange={(event) => update('nextFollowUpAt', event.target.value)} />
          </Field>
          {finance && (
            <Field id="lead-value" label="Estimated value (PHP)" error={errors.estimatedValueCentavos} hint="Optional. Used in pipeline value reporting.">
              <input id="lead-value" inputMode="decimal" className="dash-input" placeholder="0.00" value={values.estimatedValue} onChange={(event) => update('estimatedValue', event.target.value)} />
            </Field>
          )}
          <Field id="lead-message" label="Requirement / notes" error={errors.message} required className="sm:col-span-2">
            <textarea id="lead-message" rows={3} className="dash-input" value={values.message} onChange={(event) => update('message', event.target.value)} />
          </Field>
        </div>
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button variant="ghost" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving lead...' : 'Save lead'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}


