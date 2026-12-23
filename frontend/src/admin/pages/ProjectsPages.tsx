import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  FileText,
  Flag,
  FolderKanban,
  MapPin,
  Paperclip,
  Plus,
  Search,
  Trash2,
  Upload,
  UserRound,
  X,
} from 'lucide-react'
import {
  ACTIVITY_TYPES,
  ACTIVITY_TYPE_LABELS,
  PROJECT_STAGES,
  PROJECT_STAGE_LABELS,
  SERVICE_CATALOG,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
} from '@mmc/shared'
import { ApiError, apiFetch } from '../lib/api'
import { useAuth } from '../lib/auth'
import {
  centavosToPesosInput,
  formatCentavos,
  formatDate,
  formatDateTime,
  formatFileSize,
  fromDateInput,
  parsePesosToCentavos,
  toDateInput,
} from '../lib/format'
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
  buttonClass,
  cn,
} from '../components/ui'

const stageTones: Record<string, 'neutral' | 'blue' | 'gold' | 'green' | 'red' | 'navy'> = {
  draft: 'neutral',
  planning: 'blue',
  in_progress: 'navy',
  on_hold: 'gold',
  completed: 'green',
  cancelled: 'red',
}

export function ProjectsPage() {
  const { can, user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [createOpen, setCreateOpen] = useState(false)

  const params = new URLSearchParams(searchParams)
  params.set('limit', '100')
  const queryString = params.toString()
  const query = useQuery({ queryKey: ['projects', queryString], queryFn: () => apiFetch(`/projects?${queryString}`) })
  const active = searchParams.get('active') === '1'
  const stage = searchParams.get('stage') ?? ''
  const search = searchParams.get('search') ?? ''
  const projects: any[] = query.data?.items ?? []
  const canCreate = user?.role === 'admin' || user?.role === 'manager'

  function setParam(name: string, value: string) {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(name, value)
    else next.delete(name)
    setSearchParams(next, { replace: true })
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Project delivery"
        title="Active and completed projects."
        description="Track scope, milestones, tasks, progress updates, files, and team access after a lead is won."
        actions={
          canCreate && can('projects.edit') ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" /> New project
            </Button>
          ) : null
        }
      />

      <Card className="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <form
            className="flex min-w-[16rem] flex-1 gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              setParam('search', String(new FormData(event.currentTarget).get('search') ?? '').trim())
            }}
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-steel" aria-hidden="true" />
              <input
                key={search}
                name="search"
                defaultValue={search}
                className="dash-input pl-9"
                placeholder="Search project title, code, client, or location"
                aria-label="Search projects"
              />
            </div>
            <Button type="submit" variant="outline">Search</Button>
          </form>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={active}
              onClick={() => setParam('active', active ? '' : '1')}
              className={cn(
                'min-h-10 rounded-lg border px-3.5 text-xs font-bold uppercase tracking-[0.1em] transition-colors',
                active ? 'border-gold bg-gold text-ink' : 'border-line bg-white text-steel hover:border-blue/30 hover:text-ink',
              )}
            >
              Active only
            </button>
            <select aria-label="Filter by stage" className="dash-input w-auto" value={stage} onChange={(event) => setParam('stage', event.target.value)}>
              <option value="">All stages</option>
              {PROJECT_STAGES.map((item) => (
                <option key={item} value={item}>{PROJECT_STAGE_LABELS[item]}</option>
              ))}
            </select>
            {(active || stage || search) && (
              <Button variant="ghost" onClick={() => setSearchParams(new URLSearchParams(), { replace: true })}>
                Clear
              </Button>
            )}
          </div>
        </div>
      </Card>

      {query.isLoading ? (
        <LoadingState label="Loading projects..." />
      ) : query.isError ? (
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Could not load projects.'} onRetry={() => query.refetch()} />
      ) : projects.length === 0 ? (
        <EmptyState
          title={active || stage || search ? 'No projects match these filters' : 'No projects yet'}
          description="Convert a won lead from the Leads page, or create a project for an existing client."
          action={canCreate && can('projects.edit') ? <Button onClick={() => setCreateOpen(true)}>Create a project</Button> : undefined}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <Link
              key={project.id}
              to={`/admin/projects/${project.id}`}
              className="group flex flex-col rounded-xl border border-line bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-blue/35 hover:shadow-lift"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  <Badge tone={stageTones[project.stage] ?? 'neutral'}>{project.stageLabel}</Badge>
                  {project.overdueTasks > 0 && <Badge tone="red">{project.overdueTasks} overdue task{project.overdueTasks === 1 ? '' : 's'}</Badge>}
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-steel group-hover:text-blue" aria-hidden="true" />
              </div>
              <p className="mt-3 text-[0.65rem] font-bold uppercase tracking-[0.14em] text-steel">{project.code}</p>
              <h2 className="mt-1 font-display text-2xl font-bold uppercase leading-none text-ink group-hover:text-blue">{project.title}</h2>
              <p className="mt-2 text-sm text-steel">{project.clientName ?? 'Client'} · {project.location}</p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-steel">
                <UserRound className="h-3.5 w-3.5" aria-hidden="true" /> {project.managerName ?? 'Unassigned manager'}
              </p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {project.services.slice(0, 2).map((service: any) => (
                  <Badge key={service.id} tone="neutral">{service.label}</Badge>
                ))}
                {project.services.length > 2 && <Badge tone="neutral">+{project.services.length - 2}</Badge>}
              </div>
              <div className="mt-auto flex items-end justify-between gap-3 border-t border-line pt-4 text-xs text-steel">
                <span>{project.openTasks} open task{project.openTasks === 1 ? '' : 's'}</span>
                {project.contractValueCentavos != null ? (
                  <span className="font-display text-xl font-bold leading-none text-ink">{formatCentavos(project.contractValueCentavos, { compact: true })}</span>
                ) : (
                  <span>Updated {formatDate(project.progressUpdatedAt)}</span>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}

      {createOpen && (
        <CreateProjectModal
          onClose={() => setCreateOpen(false)}
          onCreated={(id) => {
            queryClient.invalidateQueries({ queryKey: ['projects'] })
            queryClient.invalidateQueries({ queryKey: ['report'] })
            setCreateOpen(false)
            navigate(`/admin/projects/${id}`)
          }}
        />
      )}
    </div>
  )
}

function CreateProjectModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { can } = useAuth()
  const finance = can('financials.view')
  const clientsQuery = useQuery({ queryKey: ['clients', 'project-options'], queryFn: () => apiFetch('/clients?limit=100') })
  const usersQuery = useQuery({ queryKey: ['users', 'options'], queryFn: () => apiFetch<any[]>('/users/options') })
  const [values, setValues] = useState({
    title: '',
    clientId: '',
    location: '',
    managerId: '',
    stage: 'planning',
    serviceIds: [] as string[],
    estimated: '',
    contract: '',
    start: '',
    end: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  function update(field: string, value: any) {
    setValues((previous) => ({ ...previous, [field]: value }))
  }
  function toggleService(id: string) {
    setValues((previous) => ({
      ...previous,
      serviceIds: previous.serviceIds.includes(id) ? previous.serviceIds.filter((item) => item !== id) : [...previous.serviceIds, id],
    }))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setErrors({})
    try {
      const payload: Record<string, unknown> = {
        title: values.title.trim(),
        clientId: values.clientId,
        location: values.location.trim(),
        serviceIds: values.serviceIds,
        stage: values.stage,
        ...(values.managerId ? { managerId: values.managerId } : {}),
        ...(values.start ? { targetStartDate: fromDateInput(values.start) } : {}),
        ...(values.end ? { targetEndDate: fromDateInput(values.end) } : {}),
      }
      if (finance) {
        if (values.estimated.trim()) payload.estimatedValueCentavos = parsePesosToCentavos(values.estimated)
        if (values.contract.trim()) payload.contractValueCentavos = parsePesosToCentavos(values.contract)
      }
      setSaving(true)
      const data = await apiFetch('/projects', { method: 'POST', body: payload })
      onCreated(data.project.id)
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.message)
        setErrors(caught.fields)
      } else if (caught instanceof Error && caught.message.includes('amount')) {
        setError(caught.message)
      } else {
        setError('Could not create the project.')
      }
      setSaving(false)
    }
  }

  const clients = clientsQuery.data?.items ?? []
  const users = usersQuery.data ?? []

  return (
    <Modal open onClose={onClose} title="New project" description="Create a project directly for an existing client. Leads should be converted from the lead record instead." size="lg">
      <form onSubmit={submit} className="space-y-4">
        {error && <Notice tone="red">{error}</Notice>}
        {clients.length === 0 && !clientsQuery.isLoading && (
          <Notice tone="gold">No clients exist yet. Convert a lead or create a client from the Clients page first.</Notice>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="project-title" label="Project title" error={errors.title} required className="sm:col-span-2">
            <input id="project-title" className="dash-input" value={values.title} onChange={(event) => update('title', event.target.value)} />
          </Field>
          <Field id="project-client" label="Client" error={errors.clientId} required>
            <select id="project-client" className="dash-input" value={values.clientId} onChange={(event) => update('clientId', event.target.value)}>
              <option value="">Select a client</option>
              {clients.map((client: any) => (
                <option key={client.id} value={client.id}>{client.name}</option>
              ))}
            </select>
          </Field>
          <Field id="project-stage" label="Stage" error={errors.stage}>
            <select id="project-stage" className="dash-input" value={values.stage} onChange={(event) => update('stage', event.target.value)}>
              {PROJECT_STAGES.map((item) => <option key={item} value={item}>{PROJECT_STAGE_LABELS[item]}</option>)}
            </select>
          </Field>
          <Field id="project-location" label="Location" error={errors.location} required className="sm:col-span-2">
            <input id="project-location" className="dash-input" value={values.location} onChange={(event) => update('location', event.target.value)} />
          </Field>
          <Field id="project-manager" label="Project manager" error={errors.managerId}>
            <select id="project-manager" className="dash-input" value={values.managerId} onChange={(event) => update('managerId', event.target.value)}>
              <option value="">Assign to me</option>
              {users.map((item) => <option key={item.id} value={item.id}>{item.fullName}</option>)}
            </select>
          </Field>
          <Field id="project-services" label="Services" error={errors.serviceIds} required>
            <div className="grid gap-1.5 rounded-lg border border-line bg-canvas/40 p-2.5">
              {SERVICE_CATALOG.map((service) => (
                <label key={service.id} className="flex items-center gap-2 text-xs text-ink">
                  <input type="checkbox" checked={values.serviceIds.includes(service.id)} onChange={() => toggleService(service.id)} className="h-4 w-4" />
                  {service.title}
                </label>
              ))}
            </div>
          </Field>
          {finance && (
            <>
              <Field id="project-estimated" label="Estimated value (PHP)" error={errors.estimatedValueCentavos}>
                <input id="project-estimated" inputMode="decimal" className="dash-input" value={values.estimated} onChange={(event) => update('estimated', event.target.value)} placeholder="0.00" />
              </Field>
              <Field id="project-contract" label="Contract value (PHP)" error={errors.contractValueCentavos}>
                <input id="project-contract" inputMode="decimal" className="dash-input" value={values.contract} onChange={(event) => update('contract', event.target.value)} placeholder="0.00" />
              </Field>
            </>
          )}
          <Field id="project-start" label="Target start" error={errors.targetStartDate}>
            <input id="project-start" type="date" className="dash-input" value={values.start} onChange={(event) => update('start', event.target.value)} />
          </Field>
          <Field id="project-end" label="Target end" error={errors.targetEndDate}>
            <input id="project-end" type="date" className="dash-input" value={values.end} onChange={(event) => update('end', event.target.value)} />
          </Field>
        </div>
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving || clients.length === 0}>{saving ? 'Creating...' : 'Create project'}</Button>
        </div>
      </form>
    </Modal>
  )
}

export function ProjectDetailPage() {
  const { id = '' } = useParams()
  const queryClient = useQueryClient()
  const { can, user } = useAuth()
  const [progressSaving, setProgressSaving] = useState(false)
  const [progressError, setProgressError] = useState('')

  const query = useQuery({ queryKey: ['project', id], queryFn: () => apiFetch(`/projects/${id}`), enabled: Boolean(id) })
  const usersQuery = useQuery({ queryKey: ['users', 'options'], queryFn: () => apiFetch<any[]>('/users/options') })

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ['project', id] })
    queryClient.invalidateQueries({ queryKey: ['projects'] })
    queryClient.invalidateQueries({ queryKey: ['tasks'] })
    queryClient.invalidateQueries({ queryKey: ['report'] })
  }

  async function markProgressReviewed() {
    setProgressError('')
    setProgressSaving(true)
    try {
      await apiFetch(`/projects/${id}`, { method: 'PATCH', body: { markProgressUpdate: true } })
      refresh()
    } catch (caught) {
      setProgressError(caught instanceof ApiError ? caught.message : 'Could not mark the project as reviewed.')
    } finally {
      setProgressSaving(false)
    }
  }

  if (query.isLoading) return <LoadingState label="Loading project..." />
  if (query.isError || !query.data) {
    return (
      <div className="space-y-4">
        <Link to="/admin/projects" className="inline-flex items-center gap-2 text-sm font-semibold text-blue">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to projects
        </Link>
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Could not load this project.'} onRetry={() => query.refetch()} />
      </div>
    )
  }

  const { project, client, milestones, tasks, files, activities, members } = query.data
  const users = usersQuery.data ?? []
  const finance = can('financials.view')
  const canManageMembers = can('projects.manageMembers')
  const isAdminOrManager = user?.role === 'admin' || user?.role === 'manager'

  return (
    <div className="space-y-5">
      <Link to="/admin/projects" className="inline-flex items-center gap-2 text-sm font-semibold text-blue hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to projects
      </Link>

      <div className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5 shadow-card sm:p-6 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={stageTones[project.stage] ?? 'neutral'}>{project.stageLabel}</Badge>
            <Badge tone="neutral">{project.code}</Badge>
          </div>
          <h1 className="mt-3 font-display text-4xl font-extrabold uppercase leading-none text-ink sm:text-5xl">{project.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-steel">
            <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-blue" aria-hidden="true" />{project.location}</span>
            <span className="inline-flex items-center gap-1.5"><UserRound className="h-4 w-4 text-blue" aria-hidden="true" />{project.managerName ?? 'Unassigned manager'}</span>
            {client && (
              <Link to={`/admin/clients/${client.id}`} className="inline-flex items-center gap-1.5 font-semibold text-blue hover:underline">
                <FolderKanban className="h-4 w-4" aria-hidden="true" />{client.name}
              </Link>
            )}
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 lg:items-end">
          <p className="text-xs text-steel">
            Last progress update: <strong className="text-ink">{formatDateTime(project.progressUpdatedAt)}</strong>
          </p>
          {can('projects.edit') && (
            <Button variant="outline" onClick={markProgressReviewed} disabled={progressSaving}>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {progressSaving ? 'Saving...' : 'Mark progress reviewed'}
            </Button>
          )}
          {progressError && <p className="text-xs text-red-700">{progressError}</p>}
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-8">
          {can('projects.edit') && (
            <ProjectEditForm
              key={`${project.id}-${project.updatedAt}`}
              project={project}
              users={users}
              canAssignManager={isAdminOrManager}
              finance={finance}
              onSaved={refresh}
            />
          )}
          <MilestonesSection projectId={id} milestones={milestones} canEdit={can('projects.edit')} onChanged={refresh} />
          <ProjectTasksSection projectId={id} tasks={tasks} users={users} canEdit={can('tasks.edit')} onChanged={refresh} />
          <ProjectActivitySection projectId={id} activities={activities} canEdit={can('projects.edit')} onChanged={refresh} />
        </div>

        <div className="space-y-5 xl:col-span-4">
          {client && (
            <Card className="p-5 sm:p-6">
              <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-blue">Client</p>
              <h2 className="mt-1 font-display text-2xl font-bold uppercase leading-none text-ink">{client.name}</h2>
              <div className="mt-3 space-y-1.5 text-sm text-steel">
                {client.email && <p className="break-all">{client.email}</p>}
                {client.phone && <p>{client.phone}</p>}
                {client.address && <p>{client.address}</p>}
              </div>
              <Link to={`/admin/clients/${client.id}`} className={buttonClass('outline', 'mt-4')}>Open client record</Link>
            </Card>
          )}

          <ProjectMembersSection project={project} members={members} users={users} canManage={canManageMembers} onChanged={refresh} />

          <ProjectFilesSection projectId={id} files={files} canUpload={can('files.upload')} onChanged={refresh} />
        </div>
      </div>
    </div>
  )
}

function ProjectEditForm({
  project,
  users,
  canAssignManager,
  finance,
  onSaved,
}: {
  project: any
  users: any[]
  canAssignManager: boolean
  finance: boolean
  onSaved: () => void
}) {
  const [title, setTitle] = useState(project.title)
  const [stage, setStage] = useState(project.stage)
  const [location, setLocation] = useState(project.location)
  const [managerId, setManagerId] = useState(project.managerId ?? '')
  const [serviceIds, setServiceIds] = useState<string[]>(project.serviceIds ?? [])
  const [estimated, setEstimated] = useState(centavosToPesosInput(project.estimatedValueCentavos))
  const [contract, setContract] = useState(centavosToPesosInput(project.contractValueCentavos))
  const [start, setStart] = useState(toDateInput(project.targetStartDate))
  const [end, setEnd] = useState(toDateInput(project.targetEndDate))
  const [error, setError] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  function toggleService(serviceId: string) {
    setServiceIds((previous) => previous.includes(serviceId) ? previous.filter((item) => item !== serviceId) : [...previous, serviceId])
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setErrors({})
    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        stage,
        location: location.trim(),
        serviceIds,
        targetStartDate: fromDateInput(start),
        targetEndDate: fromDateInput(end),
      }
      if (canAssignManager) payload.managerId = managerId || null
      if (finance) {
        if (estimated.trim()) payload.estimatedValueCentavos = parsePesosToCentavos(estimated)
        if (contract.trim()) payload.contractValueCentavos = parsePesosToCentavos(contract)
      }
      setSaving(true)
      await apiFetch(`/projects/${project.id}`, { method: 'PATCH', body: payload })
      onSaved()
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.message)
        setErrors(caught.fields)
      } else setError(caught instanceof Error ? caught.message : 'Could not update the project.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Project details</h2>
      <form onSubmit={submit} className="mt-4 space-y-4">
        {error && <Notice tone="red">{error}</Notice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="edit-project-title" label="Title" error={errors.title} required className="sm:col-span-2">
            <input id="edit-project-title" className="dash-input" value={title} onChange={(event) => setTitle(event.target.value)} />
          </Field>
          <Field id="edit-project-stage" label="Stage" error={errors.stage}>
            <select id="edit-project-stage" className="dash-input" value={stage} onChange={(event) => setStage(event.target.value)}>
              {PROJECT_STAGES.map((item) => <option key={item} value={item}>{PROJECT_STAGE_LABELS[item]}</option>)}
            </select>
          </Field>
          {canAssignManager && (
            <Field id="edit-project-manager" label="Project manager" error={errors.managerId}>
              <select id="edit-project-manager" className="dash-input" value={managerId} onChange={(event) => setManagerId(event.target.value)}>
                <option value="">Unassigned</option>
                {users.map((item) => <option key={item.id} value={item.id}>{item.fullName}</option>)}
              </select>
            </Field>
          )}
          <Field id="edit-project-location" label="Location" error={errors.location} required className="sm:col-span-2">
            <input id="edit-project-location" className="dash-input" value={location} onChange={(event) => setLocation(event.target.value)} />
          </Field>
          <Field id="edit-project-services" label="Services" error={errors.serviceIds} required className="sm:col-span-2">
            <div className="grid gap-1.5 rounded-lg border border-line bg-canvas/40 p-2.5 sm:grid-cols-2">
              {SERVICE_CATALOG.map((service) => (
                <label key={service.id} className="flex items-center gap-2 text-xs text-ink">
                  <input type="checkbox" checked={serviceIds.includes(service.id)} onChange={() => toggleService(service.id)} className="h-4 w-4" />
                  {service.title}
                </label>
              ))}
            </div>
          </Field>
          {finance && (
            <>
              <Field id="edit-project-estimated" label="Estimated value (PHP)" error={errors.estimatedValueCentavos}>
                <input id="edit-project-estimated" inputMode="decimal" className="dash-input" value={estimated} onChange={(event) => setEstimated(event.target.value)} placeholder="0.00" />
              </Field>
              <Field id="edit-project-contract" label="Contract value (PHP)" error={errors.contractValueCentavos}>
                <input id="edit-project-contract" inputMode="decimal" className="dash-input" value={contract} onChange={(event) => setContract(event.target.value)} placeholder="0.00" />
              </Field>
            </>
          )}
          <Field id="edit-project-start" label="Target start" error={errors.targetStartDate}>
            <input id="edit-project-start" type="date" className="dash-input" value={start} onChange={(event) => setStart(event.target.value)} />
          </Field>
          <Field id="edit-project-end" label="Target end" error={errors.targetEndDate}>
            <input id="edit-project-end" type="date" className="dash-input" value={end} onChange={(event) => setEnd(event.target.value)} />
          </Field>
        </div>
        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save project details'}</Button>
        </div>
      </form>
    </Card>
  )
}

function MilestonesSection({ projectId, milestones, canEdit, onChanged }: { projectId: string; milestones: any[]; canEdit: boolean; onChanged: () => void }) {
  const [title, setTitle] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function add(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (title.trim().length < 2) { setError('Enter a milestone title.'); return }
    setSaving(true)
    try {
      await apiFetch(`/projects/${projectId}/milestones`, { method: 'POST', body: { title: title.trim(), ...(dueAt ? { dueAt: fromDateInput(dueAt) } : {}) } })
      setTitle('')
      setDueAt('')
      onChanged()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not add the milestone.')
    } finally { setSaving(false) }
  }

  async function toggle(milestone: any) {
    try {
      await apiFetch(`/projects/${projectId}/milestones/${milestone.id}`, { method: 'PATCH', body: { completed: !milestone.isCompleted } })
      onChanged()
    } catch { setError('Could not update the milestone.') }
  }

  async function remove(milestone: any) {
    if (!window.confirm(`Delete milestone "${milestone.title}"?`)) return
    try {
      await apiFetch(`/projects/${projectId}/milestones/${milestone.id}`, { method: 'DELETE' })
      onChanged()
    } catch { setError('Could not delete the milestone.') }
  }

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center gap-2">
        <Flag className="h-5 w-5 text-blue" aria-hidden="true" />
        <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Milestones</h2>
      </div>
      {error && <div className="mt-3"><Notice tone="red">{error}</Notice></div>}
      {milestones.length === 0 ? <p className="mt-3 text-sm text-steel">No milestones yet. Add key dates such as mobilization, delivery, or turnover.</p> : (
        <ul className="mt-4 space-y-2.5">
          {milestones.map((milestone) => (
            <li key={milestone.id} className={cn('flex items-start gap-3 rounded-lg border p-3.5', milestone.isOverdue ? 'border-gold/70 bg-gold/10' : 'border-line')}>
              <button type="button" disabled={!canEdit} onClick={() => toggle(milestone)} aria-label={milestone.isCompleted ? `Reopen milestone ${milestone.title}` : `Complete milestone ${milestone.title}`} className="mt-0.5 disabled:opacity-60">
                <CheckCircle2 className={milestone.isCompleted ? 'h-5 w-5 text-emerald-600' : 'h-5 w-5 text-steel'} aria-hidden="true" />
              </button>
              <div className="min-w-0 flex-1">
                <p className={milestone.isCompleted ? 'text-sm text-steel line-through' : 'text-sm font-semibold text-ink'}>{milestone.title}</p>
                <p className="mt-0.5 text-xs text-steel">
                  {milestone.dueAt ? `Due ${formatDate(milestone.dueAt)}` : 'No due date'}
                  {milestone.completedAt ? ` · Completed ${formatDate(milestone.completedAt)}` : milestone.isOverdue ? ' · Overdue' : ''}
                </p>
                {milestone.notes && <p className="mt-1 text-xs text-steel">{milestone.notes}</p>}
              </div>
              {canEdit && (
                <button type="button" onClick={() => remove(milestone)} aria-label={`Delete milestone ${milestone.title}`} className="text-steel hover:text-red-700">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <form onSubmit={add} className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_11rem_auto] sm:items-end">
          <Field id="new-milestone-title" label="Milestone" required>
            <input id="new-milestone-title" className="dash-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Turnover and punch list" />
          </Field>
          <Field id="new-milestone-due" label="Due date">
            <input id="new-milestone-due" type="date" className="dash-input" value={dueAt} onChange={(event) => setDueAt(event.target.value)} />
          </Field>
          <Button type="submit" variant="outline" disabled={saving} className="min-h-10">{saving ? 'Adding...' : 'Add milestone'}</Button>
        </form>
      )}
    </Card>
  )
}

function ProjectTasksSection({ projectId, tasks, users, canEdit, onChanged }: { projectId: string; tasks: any[]; users: any[]; canEdit: boolean; onChanged: () => void }) {
  const [title, setTitle] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [assigneeId, setAssigneeId] = useState('')
  const [priority, setPriority] = useState('medium')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function add(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (title.trim().length < 2) { setError('Enter a task title.'); return }
    setSaving(true)
    try {
      await apiFetch('/tasks', {
        method: 'POST',
        body: {
          title: title.trim(),
          projectId,
          priority,
          ...(dueAt ? { dueAt: fromDateInput(dueAt) } : {}),
          ...(assigneeId ? { assigneeId } : {}),
        },
      })
      setTitle(''); setDueAt(''); setAssigneeId(''); setPriority('medium')
      onChanged()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not add the task.')
    } finally { setSaving(false) }
  }

  async function toggle(task: any) {
    try {
      await apiFetch(`/tasks/${task.id}`, { method: 'PATCH', body: { status: task.status === 'done' ? 'open' : 'done' } })
      onChanged()
    } catch { setError('Could not update the task.') }
  }

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Project tasks</h2>
      {error && <div className="mt-3"><Notice tone="red">{error}</Notice></div>}
      {tasks.length === 0 ? <p className="mt-3 text-sm text-steel">No tasks on this project yet.</p> : (
        <ul className="mt-4 divide-y divide-line">
          {tasks.map((task: any) => (
            <li key={task.id} className="flex items-start gap-3 py-3">
              <button type="button" disabled={!canEdit} onClick={() => toggle(task)} aria-label={task.status === 'done' ? `Reopen task ${task.title}` : `Complete task ${task.title}`} className="mt-0.5 disabled:opacity-60">
                <CheckCircle2 className={task.status === 'done' ? 'h-4 w-4 text-emerald-600' : 'h-4 w-4 text-steel'} aria-hidden="true" />
              </button>
              <div className="min-w-0 flex-1">
                <p className={task.status === 'done' ? 'text-sm text-steel line-through' : 'text-sm font-medium text-ink'}>{task.title}</p>
                <p className="mt-0.5 text-xs text-steel">
                  {task.assigneeName ?? 'Unassigned'}
                  {task.dueAt ? ` · ${formatDate(task.dueAt)}` : ''}
                  {task.isOverdue ? ' · Overdue' : ''} · {TASK_PRIORITY_LABELS[task.priority as keyof typeof TASK_PRIORITY_LABELS] ?? task.priority}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <form onSubmit={add} className="mt-4 space-y-3 border-t border-line pt-4">
          <Field id="new-project-task-title" label="Add task" required>
            <input id="new-project-task-title" className="dash-input" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Order finishing materials" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field id="new-project-task-due" label="Due">
              <input id="new-project-task-due" type="date" className="dash-input" value={dueAt} onChange={(event) => setDueAt(event.target.value)} />
            </Field>
            <Field id="new-project-task-assignee" label="Assignee">
              <select id="new-project-task-assignee" className="dash-input" value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
                <option value="">Me</option>
                {users.map((user) => <option key={user.id} value={user.id}>{user.fullName}</option>)}
              </select>
            </Field>
            <Field id="new-project-task-priority" label="Priority">
              <select id="new-project-task-priority" className="dash-input" value={priority} onChange={(event) => setPriority(event.target.value)}>
                {TASK_PRIORITIES.map((item) => <option key={item} value={item}>{TASK_PRIORITY_LABELS[item]}</option>)}
              </select>
            </Field>
          </div>
          <Button type="submit" variant="outline" disabled={saving}>{saving ? 'Adding...' : 'Add task'}</Button>
        </form>
      )}
    </Card>
  )
}

function ProjectActivitySection({ projectId, activities, canEdit, onChanged }: { projectId: string; activities: any[]; canEdit: boolean; onChanged: () => void }) {
  const [type, setType] = useState('note')
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!body.trim()) { setError('Add a progress update first.'); return }
    setSaving(true)
    try {
      await apiFetch(`/projects/${projectId}/activities`, { method: 'POST', body: { type, body: body.trim() } })
      setBody('')
      onChanged()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not log the update.')
    } finally { setSaving(false) }
  }

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Progress updates</h2>
      {error && <div className="mt-3"><Notice tone="red">{error}</Notice></div>}
      {canEdit && (
        <form onSubmit={submit} className="mt-4 space-y-3 rounded-lg border border-line bg-canvas/50 p-4">
          <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
            <Field id="project-activity-type" label="Update type">
              <select id="project-activity-type" className="dash-input" value={type} onChange={(event) => setType(event.target.value)}>
                {ACTIVITY_TYPES.map((item) => <option key={item} value={item}>{ACTIVITY_TYPE_LABELS[item]}</option>)}
              </select>
            </Field>
            <Field id="project-activity-body" label="Progress note" required>
              <textarea id="project-activity-body" rows={2} className="dash-input" value={body} onChange={(event) => setBody(event.target.value)} placeholder="What moved forward on site or in planning?" />
            </Field>
          </div>
          <Button type="submit" disabled={saving}>{saving ? 'Posting...' : 'Log progress update'}</Button>
        </form>
      )}
      {activities.length === 0 ? <p className="mt-4 text-sm text-steel">No progress updates logged yet.</p> : (
        <ol className="mt-4 space-y-4">
          {activities.map((activity: any) => (
            <li key={activity.id} className="border-b border-line pb-4 last:border-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="blue">{ACTIVITY_TYPE_LABELS[activity.type as keyof typeof ACTIVITY_TYPE_LABELS] ?? activity.type}</Badge>
                <span className="text-xs text-steel">{activity.actorName} · {formatDateTime(activity.occurredAt)}</span>
              </div>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink">{activity.body}</p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

function ProjectMembersSection({ project, members, users, canManage, onChanged }: { project: any; members: any[]; users: any[]; canManage: boolean; onChanged: () => void }) {
  const [userId, setUserId] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function add(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!userId) { setError('Choose a team member.'); return }
    setSaving(true)
    try {
      await apiFetch(`/projects/${project.id}/members`, { method: 'POST', body: { userId } })
      setUserId('')
      onChanged()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not add the member.')
    } finally { setSaving(false) }
  }

  async function remove(memberId: string) {
    setError('')
    try {
      await apiFetch(`/projects/${project.id}/members/${memberId}`, { method: 'DELETE' })
      onChanged()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not remove the member.')
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Project team</h2>
      {error && <div className="mt-3"><Notice tone="red">{error}</Notice></div>}
      {members.length === 0 ? <p className="mt-3 text-sm text-steel">No team members assigned.</p> : (
        <ul className="mt-3 space-y-2">
          {members.map((member: any) => (
            <li key={member.id} className="flex items-center justify-between gap-3 rounded-lg border border-line p-2.5 text-sm">
              <div>
                <p className="font-medium text-ink">{member.fullName}</p>
                <p className="text-xs text-steel">{member.email} · {member.role}</p>
              </div>
              {canManage && members.length > 1 && (
                <button type="button" onClick={() => remove(member.id)} aria-label={`Remove ${member.fullName} from project`} className="text-steel hover:text-red-700">
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canManage && (
        <form onSubmit={add} className="mt-4 flex gap-2 border-t border-line pt-4">
          <select aria-label="Team member to add" className="dash-input" value={userId} onChange={(event) => setUserId(event.target.value)}>
            <option value="">Add a team member</option>
            {users.filter((item) => !members.some((member: any) => member.userId === item.id)).map((item) => (
              <option key={item.id} value={item.id}>{item.fullName}</option>
            ))}
          </select>
          <Button type="submit" variant="outline" disabled={saving}>{saving ? 'Adding...' : 'Add'}</Button>
        </form>
      )}
    </Card>
  )
}

function ProjectFilesSection({ projectId, files, canUpload, onChanged }: { projectId: string; files: any[]; canUpload: boolean; onChanged: () => void }) {
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const form = event.currentTarget
    const fileInput = form.elements.namedItem('file') as HTMLInputElement | null
    if (!fileInput?.files?.[0]) { setError('Choose a file to upload.'); return }
    const data = new FormData()
    data.append('entityType', 'project')
    data.append('entityId', projectId)
    data.append('file', fileInput.files[0])
    setUploading(true)
    try {
      await apiFetch('/files', { method: 'POST', body: data, isForm: true })
      form.reset()
      onChanged()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not upload the file.')
    } finally { setUploading(false) }
  }

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase leading-none text-ink">
        <Paperclip className="h-5 w-5 text-blue" aria-hidden="true" /> Project files
      </h2>
      {error && <div className="mt-3"><Notice tone="red">{error}</Notice></div>}
      {files.length === 0 ? <p className="mt-3 text-sm text-steel">No files uploaded.</p> : (
        <ul className="mt-3 space-y-2">
          {files.map((file: any) => (
            <li key={file.id} className="flex items-start gap-2.5 rounded-lg border border-line p-3 text-sm">
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-blue" aria-hidden="true" />
              <div className="min-w-0">
                <a href={`/api/admin/files/${file.id}/content?inline=1`} target="_blank" rel="noopener noreferrer" className="break-all font-medium text-ink hover:text-blue hover:underline">{file.originalName}</a>
                <p className="text-xs text-steel">{formatFileSize(file.size)} · {file.uploaderName} · {formatDate(file.createdAt)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {canUpload && (
        <form onSubmit={upload} className="mt-4 space-y-2.5 border-t border-line pt-4">
          <label htmlFor="project-file" className="block text-[0.68rem] font-bold uppercase tracking-[0.12em] text-ink">Upload a file</label>
          <input id="project-file" name="file" type="file" className="block w-full text-xs text-steel file:mr-3 file:rounded-md file:border-0 file:bg-ink file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white" />
          <p className="text-xs text-steel">Images, PDF, Office docs, CSV, TXT, or ZIP. Up to 10 MB.</p>
          <Button type="submit" variant="outline" disabled={uploading} className="w-full">
            <Upload className="h-4 w-4" aria-hidden="true" /> {uploading ? 'Uploading...' : 'Upload file'}
          </Button>
        </form>
      )}
    </Card>
  )
}


