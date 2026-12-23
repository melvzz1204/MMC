import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Search, Trash2 } from 'lucide-react'
import {
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  type TaskStatus,
} from '@mmc/shared'
import { ApiError, apiFetch } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatDateTime, fromDateTimeInput } from '../lib/format'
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

const statusTones: Record<string, 'neutral' | 'blue' | 'gold' | 'green' | 'red'> = {
  open: 'blue',
  in_progress: 'gold',
  done: 'green',
  cancelled: 'neutral',
}

export default function TasksPage() {
  const { can, user } = useAuth()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [createOpen, setCreateOpen] = useState(false)
  const [actionError, setActionError] = useState('')

  const overdue = searchParams.get('overdue') === '1'
  const mine = searchParams.get('mine') === '1'
  const status = searchParams.get('status') ?? ''
  const search = searchParams.get('search') ?? ''

  const params = new URLSearchParams(searchParams)
  params.set('limit', '100')
  if (mine) params.set('assigneeId', 'me')
  const queryString = params.toString()

  const query = useQuery({ queryKey: ['tasks', queryString], queryFn: () => apiFetch(`/tasks?${queryString}`) })
  const usersQuery = useQuery({ queryKey: ['users', 'options'], queryFn: () => apiFetch<any[]>('/users/options') })
  const projectsQuery = useQuery({ queryKey: ['projects', 'task-options'], queryFn: () => apiFetch('/projects?limit=100') })

  const tasks: any[] = query.data?.items ?? []
  const users: any[] = usersQuery.data ?? []

  function setParam(name: string, value: string) {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(name, value)
    else next.delete(name)
    setSearchParams(next, { replace: true })
  }

  async function changeStatus(task: any, nextStatus: string) {
    setActionError('')
    try {
      await apiFetch(`/tasks/${task.id}`, { method: 'PATCH', body: { status: nextStatus } })
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      queryClient.invalidateQueries({ queryKey: ['report'] })
      queryClient.invalidateQueries({ queryKey: ['project'] })
      queryClient.invalidateQueries({ queryKey: ['lead'] })
    } catch (caught) {
      setActionError(caught instanceof ApiError ? caught.message : 'Could not update the task.')
    }
  }

  async function removeTask(task: any) {
    if (!window.confirm(`Delete task "${task.title}"?`)) return
    setActionError('')
    try {
      await apiFetch(`/tasks/${task.id}`, { method: 'DELETE' })
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      queryClient.invalidateQueries({ queryKey: ['report'] })
    } catch (caught) {
      setActionError(caught instanceof ApiError ? caught.message : 'Could not delete the task.')
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Work management"
        title="Tasks and follow-ups."
        description="Everything due across leads and projects. Overdue work is highlighted so nothing slips."
        actions={can('tasks.edit') ? <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" aria-hidden="true" /> New task</Button> : null}
      />

      {actionError && <Notice tone="red">{actionError}</Notice>}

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
              <input key={search} name="search" defaultValue={search} className="dash-input pl-9" placeholder="Search task title" aria-label="Search tasks" />
            </div>
            <Button type="submit" variant="outline">Search</Button>
          </form>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={mine} onClick={() => setParam('mine', mine ? '' : '1')} className={cn('min-h-10 rounded-lg border px-3.5 text-xs font-bold uppercase tracking-[0.1em]', mine ? 'border-gold bg-gold text-ink' : 'border-line bg-white text-steel hover:border-blue/30 hover:text-ink')}>My tasks</button>
            <button type="button" aria-pressed={overdue} onClick={() => setParam('overdue', overdue ? '' : '1')} className={cn('min-h-10 rounded-lg border px-3.5 text-xs font-bold uppercase tracking-[0.1em]', overdue ? 'border-gold bg-gold text-ink' : 'border-line bg-white text-steel hover:border-blue/30 hover:text-ink')}>Overdue</button>
            <select aria-label="Filter by task status" className="dash-input w-auto" value={status} onChange={(event) => setParam('status', event.target.value)}>
              <option value="">All statuses</option>
              {TASK_STATUSES.map((item) => <option key={item} value={item}>{TASK_STATUS_LABELS[item]}</option>)}
            </select>
            {(mine || overdue || status || search) && (
              <Button variant="ghost" onClick={() => setSearchParams(new URLSearchParams(), { replace: true })}>Clear</Button>
            )}
          </div>
        </div>
      </Card>

      {query.isLoading ? (
        <LoadingState label="Loading tasks..." />
      ) : query.isError ? (
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Could not load tasks.'} onRetry={() => query.refetch()} />
      ) : tasks.length === 0 ? (
        <EmptyState
          title={mine || overdue || status || search ? 'No tasks match these filters' : 'No tasks yet'}
          description="Add a task from here, a lead, or a project workspace."
          action={can('tasks.edit') ? <Button onClick={() => setCreateOpen(true)}>Add a task</Button> : undefined}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Linked record</th>
                  <th>Assignee</th>
                  <th>Due</th>
                  <th>Priority</th>
                  <th>Status</th>
                  {can('tasks.edit') && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {tasks.map((task) => (
                  <tr key={task.id} className={task.isOverdue ? 'bg-gold/10' : ''}>
                    <td>
                      <p className={task.status === 'done' || task.status === 'cancelled' ? 'font-medium text-steel line-through' : 'font-semibold text-ink'}>{task.title}</p>
                      {task.description && <p className="mt-0.5 text-xs text-steel">{task.description}</p>}
                    </td>
                    <td>
                      {task.projectId ? (
                        <Link to={`/admin/projects/${task.projectId}`} className="font-medium text-blue hover:underline">{task.projectCode ?? 'Project'}: {task.projectTitle}</Link>
                      ) : task.leadId ? (
                        <Link to={`/admin/leads/${task.leadId}`} className="font-medium text-blue hover:underline">Lead: {task.leadName ?? 'View lead'}</Link>
                      ) : (
                        <span className="text-steel">General task</span>
                      )}
                    </td>
                    <td>{task.assigneeName ?? <span className="text-steel">Unassigned</span>}</td>
                    <td>
                      {task.dueAt ? (
                        <span className={task.isOverdue ? 'font-semibold text-red-700' : ''}>{formatDateTime(task.dueAt)}</span>
                      ) : (
                        <span className="text-steel">No due date</span>
                      )}
                    </td>
                    <td><Badge tone={task.priority === 'high' ? 'red' : task.priority === 'medium' ? 'gold' : 'neutral'}>{TASK_PRIORITY_LABELS[task.priority as keyof typeof TASK_PRIORITY_LABELS] ?? task.priority}</Badge></td>
                    <td>
                      {can('tasks.edit') ? (
                        <select
                          aria-label={`Status for task ${task.title}`}
                          className="dash-input min-h-9 w-auto py-1.5 text-xs"
                          value={task.status}
                          onChange={(event) => changeStatus(task, event.target.value)}
                        >
                          {TASK_STATUSES.map((item) => <option key={item} value={item}>{TASK_STATUS_LABELS[item as TaskStatus]}</option>)}
                        </select>
                      ) : (
                        <Badge tone={statusTones[task.status] ?? 'neutral'}>{TASK_STATUS_LABELS[task.status as TaskStatus] ?? task.status}</Badge>
                      )}
                    </td>
                    {can('tasks.edit') && (
                      <td>
                        <button type="button" onClick={() => removeTask(task)} aria-label={`Delete task ${task.title}`} className="grid h-9 w-9 place-items-center rounded-lg border border-line text-steel hover:border-red-200 hover:text-red-700">
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {createOpen && (
        <CreateTaskModal
          users={users}
          projects={projectsQuery.data?.items ?? []}
          defaultAssignee={user?.id ?? ''}
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            queryClient.invalidateQueries({ queryKey: ['tasks'] })
            queryClient.invalidateQueries({ queryKey: ['report'] })
            setCreateOpen(false)
          }}
        />
      )}
    </div>
  )
}

function CreateTaskModal({
  users,
  projects,
  defaultAssignee,
  onClose,
  onCreated,
}: {
  users: any[]
  projects: any[]
  defaultAssignee: string
  onClose: () => void
  onCreated: () => void
}) {
  const [values, setValues] = useState({ title: '', description: '', projectId: '', assigneeId: defaultAssignee, dueAt: '', priority: 'medium' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setErrors({})
    setSaving(true)
    try {
      await apiFetch('/tasks', {
        method: 'POST',
        body: {
          title: values.title.trim(),
          description: values.description.trim() || undefined,
          ...(values.projectId ? { projectId: values.projectId } : {}),
          ...(values.assigneeId ? { assigneeId: values.assigneeId } : {}),
          ...(values.dueAt ? { dueAt: fromDateTimeInput(values.dueAt) } : {}),
          priority: values.priority,
        },
      })
      onCreated()
    } catch (caught) {
      if (caught instanceof ApiError) { setError(caught.message); setErrors(caught.fields) } else setError('Could not create the task.')
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} title="New task" description="Create a general task or link it to a project you can access.">
      <form onSubmit={submit} className="space-y-4">
        {error && <Notice tone="red">{error}</Notice>}
        <Field id="task-title" label="Task title" error={errors.title} required>
          <input id="task-title" className="dash-input" value={values.title} onChange={(event) => setValues({ ...values, title: event.target.value })} />
        </Field>
        <Field id="task-description" label="Description" error={errors.description}>
          <textarea id="task-description" rows={2} className="dash-input" value={values.description} onChange={(event) => setValues({ ...values, description: event.target.value })} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="task-project" label="Linked project" error={errors.projectId}>
            <select id="task-project" className="dash-input" value={values.projectId} onChange={(event) => setValues({ ...values, projectId: event.target.value })}>
              <option value="">No project (general task)</option>
              {projects.map((project: any) => <option key={project.id} value={project.id}>{project.code} · {project.title}</option>)}
            </select>
          </Field>
          <Field id="task-assignee" label="Assignee" error={errors.assigneeId}>
            <select id="task-assignee" className="dash-input" value={values.assigneeId} onChange={(event) => setValues({ ...values, assigneeId: event.target.value })}>
              <option value="">Unassigned</option>
              {users.map((item) => <option key={item.id} value={item.id}>{item.fullName}</option>)}
            </select>
          </Field>
          <Field id="task-due" label="Due date and time" error={errors.dueAt}>
            <input id="task-due" type="datetime-local" className="dash-input" value={values.dueAt} onChange={(event) => setValues({ ...values, dueAt: event.target.value })} />
          </Field>
          <Field id="task-priority" label="Priority" error={errors.priority}>
            <select id="task-priority" className="dash-input" value={values.priority} onChange={(event) => setValues({ ...values, priority: event.target.value })}>
              {TASK_PRIORITIES.map((item) => <option key={item} value={item}>{TASK_PRIORITY_LABELS[item]}</option>)}
            </select>
          </Field>
        </div>
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Create task'}</Button>
        </div>
      </form>
    </Modal>
  )
}
