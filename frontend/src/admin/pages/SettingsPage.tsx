import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Save } from 'lucide-react'
import { ROLE_LABELS, ROLES, type Role } from '@mmc/shared'
import { ApiError, apiFetch } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatDateTime } from '../lib/format'
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Field,
  LoadingState,
  Notice,
  PageHeader,
  cn,
} from '../components/ui'

type Tab = 'team' | 'company' | 'reasons' | 'audit'

export default function SettingsPage() {
  const { can, user } = useAuth()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<Tab>('team')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const settingsQuery = useQuery({ queryKey: ['settings'], queryFn: () => apiFetch('/settings') })
  const usersQuery = useQuery({ queryKey: ['users'], queryFn: () => apiFetch<any[]>('/users'), enabled: can('users.invite') || can('users.manage') })
  const reasonsQuery = useQuery({
    queryKey: ['loss-reasons', 'all', can('settings.manage')],
    queryFn: () => apiFetch<any[]>(`/loss-reasons${can('settings.manage') ? '?includeInactive=1' : ''}`),
  })
  const auditQuery = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => apiFetch('/audit-logs?limit=50'),
    enabled: can('audit.view') && tab === 'audit',
  })

  const tabs: Array<{ id: Tab; label: string; visible: boolean }> = [
    { id: 'team', label: 'Team', visible: can('users.invite') || can('users.manage') },
    { id: 'company', label: 'Company & targets', visible: can('settings.view') },
    { id: 'reasons', label: 'Loss reasons', visible: Boolean(settingsQuery.data) },
    { id: 'audit', label: 'Audit log', visible: can('audit.view') },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="Settings and team."
        description="Staff access, company profile, reporting targets, loss reasons, and the audit trail."
      />

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1.5" role="tablist" aria-label="Settings sections">
        {tabs.filter((item) => item.visible).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => {
              setTab(item.id)
              setMessage('')
              setError('')
            }}
            className={cn(
              'min-h-10 whitespace-nowrap rounded-lg px-3.5 text-xs font-bold uppercase tracking-[0.1em] transition-colors',
              tab === item.id ? 'bg-ink text-white' : 'text-steel hover:bg-canvas hover:text-ink',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {message && <Notice tone="green">{message}</Notice>}
      {error && <Notice tone="red">{error}</Notice>}

      {tab === 'team' && (usersQuery.isLoading ? <LoadingState label="Loading team..." /> : usersQuery.isError ? (
        <ErrorState message={usersQuery.error instanceof ApiError ? usersQuery.error.message : 'Could not load the team.'} onRetry={() => usersQuery.refetch()} />
      ) : (
        <TeamTab
          users={usersQuery.data ?? []}
          currentUserId={user?.id ?? ''}
          onMessage={setMessage}
          onError={setError}
        />
      ))}

      {tab === 'company' && (settingsQuery.isLoading ? <LoadingState /> : settingsQuery.isError ? (
        <ErrorState message="Could not load settings." onRetry={() => settingsQuery.refetch()} />
      ) : (
        <SettingsForm
          settings={settingsQuery.data}
          canManage={can('settings.manage')}
          onSaved={() => {
            settingsQuery.refetch()
            setMessage('Settings saved.')
            setError('')
          }}
        />
      ))}

      {tab === 'reasons' && (reasonsQuery.isLoading ? <LoadingState /> : reasonsQuery.isError ? (
        <ErrorState message="Could not load loss reasons." onRetry={() => reasonsQuery.refetch()} />
      ) : (
        <LossReasonsTab
          reasons={reasonsQuery.data ?? []}
          canManage={can('settings.manage')}
          onChanged={() => {
            queryClient.invalidateQueries({ queryKey: ['loss-reasons'] })
          }}
          onMessage={setMessage}
          onError={setError}
        />
      ))}

      {tab === 'audit' && (auditQuery.isLoading ? <LoadingState label="Loading audit trail..." /> : auditQuery.isError ? (
        <ErrorState message="Could not load the audit log." onRetry={() => auditQuery.refetch()} />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="dash-table">
              <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Summary</th><th>Entity</th></tr></thead>
              <tbody>
                {(auditQuery.data?.items ?? []).map((log: any) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap">{formatDateTime(log.createdAt)}</td>
                    <td>{log.actorName} <span className="text-xs text-steel">({log.actorRole})</span></td>
                    <td><Badge tone="neutral">{log.action}</Badge></td>
                    <td>{log.summary || 'No summary'}</td>
                    <td className="text-xs text-steel">{log.entityType}{log.entityId ? ` · ${log.entityId}` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
    </div>
  )
}

function TeamTab({
  users,
  currentUserId,
  onMessage,
  onError,
}: {
  users: any[]
  currentUserId: string
  onMessage: (value: string) => void
  onError: (value: string) => void
}) {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const canManage = can('users.manage')
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [role, setRole] = useState<Role>('staff')
  const [inviteUrl, setInviteUrl] = useState('')
  const [saving, setSaving] = useState(false)

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['users'] })
    await queryClient.invalidateQueries({ queryKey: ['users', 'options'] })
  }

  async function invite(event: FormEvent) {
    event.preventDefault()
    onMessage('')
    onError('')
    setInviteUrl('')
    setSaving(true)
    try {
      const data = await apiFetch('/users/invite', { method: 'POST', body: { email: email.trim(), fullName: fullName.trim(), role } })
      setEmail('')
      setFullName('')
      setRole('staff')
      if (data.inviteUrl) setInviteUrl(data.inviteUrl)
      onMessage(`Invitation sent to ${data.email}.`)
      await refresh()
    } catch (caught) {
      onError(caught instanceof ApiError ? caught.message : 'Could not send the invitation.')
    } finally {
      setSaving(false)
    }
  }

  async function updateUser(target: any, changes: Record<string, unknown>) {
    onMessage('')
    onError('')
    try {
      await apiFetch(`/users/${target.id}`, { method: 'PATCH', body: changes })
      onMessage(`Updated ${target.fullName}.`)
      await refresh()
    } catch (caught) {
      onError(caught instanceof ApiError ? caught.message : 'Could not update the team member.')
    }
  }

  const allowedInviteRoles: Role[] = canManage ? [...ROLES] : ['staff']

  return (
    <div className="grid gap-5 xl:grid-cols-12">
      <Card className="p-5 sm:p-6 xl:col-span-5">
        <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Invite a team member</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-steel">
          {canManage ? 'Admins can invite any role. Staff accounts are scoped to assigned leads and projects.' : 'Managers can invite Staff accounts. An Admin can change roles later.'}
        </p>
        <form onSubmit={invite} className="mt-4 space-y-4">
          <Field id="invite-fullName" label="Full name" required>
            <input id="invite-fullName" className="dash-input" value={fullName} onChange={(event) => setFullName(event.target.value)} />
          </Field>
          <Field id="invite-email" label="Email" required>
            <input id="invite-email" type="email" className="dash-input" value={email} onChange={(event) => setEmail(event.target.value)} />
          </Field>
          <Field id="invite-role" label="Role">
            <select id="invite-role" className="dash-input" value={role} onChange={(event) => setRole(event.target.value as Role)} disabled={!canManage}>
              {allowedInviteRoles.map((item) => <option key={item} value={item}>{ROLE_LABELS[item]}</option>)}
            </select>
          </Field>
          {!canManage && <p className="text-xs text-steel">Inviting: Staff only</p>}
          <Button type="submit" disabled={saving || !fullName.trim() || !email.trim()}>{saving ? 'Sending...' : 'Send invitation'}</Button>
        </form>
        {inviteUrl && (
          <div className="mt-4">
            <Notice tone="gold">
              Email delivery is not configured in this environment. Share this one-time invite link directly:<br />
              <span className="mt-1 block break-all font-mono text-xs">{inviteUrl}</span>
            </Notice>
          </div>
        )}
      </Card>

      <Card className="overflow-hidden xl:col-span-7">
        <div className="border-b border-line px-5 py-4 sm:px-6">
          <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Team directory</h2>
          <p className="mt-1 text-xs text-steel">
            {canManage ? 'Change roles, account status, or Staff financial visibility. Changes apply on the next request.' : 'Read-only directory. Only an Admin can change roles or disable accounts.'}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="dash-table min-w-[44rem]">
            <thead><tr><th>Member</th><th>Role</th><th>Status</th><th>Last sign-in</th>{canManage && <th>Financials</th>}</tr></thead>
            <tbody>
              {users.map((member) => (
                <tr key={member.id}>
                  <td>
                    <p className="font-semibold text-ink">{member.fullName}{member.id === currentUserId ? ' (you)' : ''}</p>
                    <p className="break-all text-xs text-steel">{member.email}</p>
                  </td>
                  <td>
                    {canManage ? (
                      <select aria-label={`Role for ${member.fullName}`} className="dash-input min-h-9 w-auto py-1.5 text-xs" value={member.role} onChange={(event) => updateUser(member, { role: event.target.value })}>
                        {ROLES.map((item) => <option key={item} value={item}>{ROLE_LABELS[item]}</option>)}
                      </select>
                    ) : <Badge tone="blue">{ROLE_LABELS[member.role as Role]}</Badge>}
                  </td>
                  <td>
                    {canManage && member.id !== currentUserId ? (
                      <select aria-label={`Status for ${member.fullName}`} className="dash-input min-h-9 w-auto py-1.5 text-xs" value={member.status} onChange={(event) => updateUser(member, { status: event.target.value })}>
                        <option value="active">Active</option>
                        <option value="disabled">Disabled</option>
                      </select>
                    ) : <Badge tone={member.status === 'active' ? 'green' : 'neutral'}>{member.status}</Badge>}
                  </td>
                  <td className="whitespace-nowrap">{member.lastLoginAt ? formatDateTime(member.lastLoginAt) : 'Never'}</td>
                  {canManage && (
                    <td>
                      {member.role === 'staff' ? (
                        <label className="inline-flex items-center gap-2 text-xs text-steel">
                          <input type="checkbox" checked={member.canViewFinancials} onChange={(event) => updateUser(member, { canViewFinancials: event.target.checked })} className="h-4 w-4" />
                          View
                        </label>
                      ) : <span className="text-xs text-steel">Role default</span>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

function SettingsForm({ settings, canManage, onSaved }: { settings: any; canManage: boolean; onSaved: () => void }) {
  const [company, setCompany] = useState({ ...settings.company })
  const [targets, setTargets] = useState({ ...settings.targets })
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setFieldErrors({})
    setSaving(true)
    try {
      await apiFetch('/settings', {
        method: 'PATCH',
        body: {
          company,
          targets: {
            firstResponseMinutes: Number(targets.firstResponseMinutes),
            staleLeadDays: Number(targets.staleLeadDays),
            projectUpdateStaleDays: Number(targets.projectUpdateStaleDays),
          },
        },
      })
      onSaved()
    } catch (caught) {
      if (caught instanceof ApiError) { setError(caught.message); setFieldErrors(caught.fields) } else setError('Could not save settings.')
    } finally { setSaving(false) }
  }

  return (
    <form onSubmit={submit} className="grid gap-5 xl:grid-cols-12">
      {error && <div className="xl:col-span-12"><Notice tone="red">{error}</Notice></div>}
      {!canManage && <div className="xl:col-span-12"><Notice tone="blue">Only an Admin can edit company settings and targets. Values are read-only for your role.</Notice></div>}
      <Card className="p-5 sm:p-6 xl:col-span-7">
        <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Company profile</h2>
        <p className="mt-1 text-sm text-steel">Used as the reference profile for the dashboard. Landing page content remains in the frontend data files.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field id="settings-name" label="Company name" error={fieldErrors.company} className="sm:col-span-2">
            <input id="settings-name" className="dash-input" value={company.name} disabled={!canManage} onChange={(event) => setCompany({ ...company, name: event.target.value })} />
          </Field>
          <Field id="settings-email" label="Email">
            <input id="settings-email" type="email" className="dash-input" value={company.email} disabled={!canManage} onChange={(event) => setCompany({ ...company, email: event.target.value })} />
          </Field>
          <Field id="settings-phone" label="Phone">
            <input id="settings-phone" className="dash-input" value={company.phone} disabled={!canManage} onChange={(event) => setCompany({ ...company, phone: event.target.value })} />
          </Field>
          <Field id="settings-address" label="Address" className="sm:col-span-2">
            <textarea id="settings-address" rows={2} className="dash-input" value={company.address} disabled={!canManage} onChange={(event) => setCompany({ ...company, address: event.target.value })} />
          </Field>
        </div>
      </Card>
      <Card className="p-5 sm:p-6 xl:col-span-5">
        <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Reporting targets</h2>
        <p className="mt-1 text-sm text-steel">These thresholds drive the insights and project risk flags. Set realistic targets for your team.</p>
        <div className="mt-4 space-y-4">
          <Field id="target-response" label="First response target (minutes)" error={fieldErrors['targets.firstResponseMinutes']} hint="Used to flag uncontacted leads that exceed your response target.">
            <input id="target-response" type="number" min={1} max={43200} className="dash-input" value={targets.firstResponseMinutes} disabled={!canManage} onChange={(event) => setTargets({ ...targets, firstResponseMinutes: Number(event.target.value) })} />
          </Field>
          <Field id="target-stale" label="Stale lead threshold (days)" error={fieldErrors['targets.staleLeadDays']} hint="Open leads with no activity for this many days appear in stale-lead insights.">
            <input id="target-stale" type="number" min={1} max={365} className="dash-input" value={targets.staleLeadDays} disabled={!canManage} onChange={(event) => setTargets({ ...targets, staleLeadDays: Number(event.target.value) })} />
          </Field>
          <Field id="target-project" label="Project update threshold (days)" error={fieldErrors['targets.projectUpdateStaleDays']} hint="Active projects with no progress update for this many days are flagged.">
            <input id="target-project" type="number" min={1} max={365} className="dash-input" value={targets.projectUpdateStaleDays} disabled={!canManage} onChange={(event) => setTargets({ ...targets, projectUpdateStaleDays: Number(event.target.value) })} />
          </Field>
        </div>
        {canManage && (
          <Button type="submit" disabled={saving} className="mt-5 w-full">
            <Save className="h-4 w-4" aria-hidden="true" /> {saving ? 'Saving...' : 'Save settings'}
          </Button>
        )}
      </Card>
    </form>
  )
}

function LossReasonsTab({
  reasons,
  canManage,
  onChanged,
  onMessage,
  onError,
}: {
  reasons: any[]
  canManage: boolean
  onChanged: () => void
  onMessage: (value: string) => void
  onError: (value: string) => void
}) {
  const [newLabel, setNewLabel] = useState('')
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState('')

  async function add(event: FormEvent) {
    event.preventDefault()
    onMessage('')
    onError('')
    if (newLabel.trim().length < 2) { onError('Enter a loss reason label.'); return }
    try {
      await apiFetch('/loss-reasons', { method: 'POST', body: { label: newLabel.trim() } })
      setNewLabel('')
      onMessage('Loss reason added.')
      onChanged()
    } catch (caught) {
      onError(caught instanceof ApiError ? caught.message : 'Could not add the loss reason.')
    }
  }

  async function save(reason: any, changes: Record<string, unknown>) {
    onMessage('')
    onError('')
    setSaving(reason.id)
    try {
      await apiFetch(`/loss-reasons/${reason.id}`, { method: 'PATCH', body: changes })
      onChanged()
      if (changes.label) onMessage('Loss reason updated.')
    } catch (caught) {
      onError(caught instanceof ApiError ? caught.message : 'Could not update the loss reason.')
    } finally {
      setSaving('')
    }
  }

  return (
    <div className="grid gap-5 xl:grid-cols-12">
      <Card className="p-5 sm:p-6 xl:col-span-5">
        <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Add a loss reason</h2>
        <p className="mt-1 text-sm text-steel">Loss reasons are required when a lead is marked Lost. Clear, specific reasons make win/loss reporting useful.</p>
        {canManage ? (
          <form onSubmit={add} className="mt-4 space-y-3">
            <Field id="new-loss-reason" label="Reason label" required>
              <input id="new-loss-reason" className="dash-input" value={newLabel} onChange={(event) => setNewLabel(event.target.value)} placeholder="e.g. Permit delay" />
            </Field>
            <Button type="submit"><Plus className="h-4 w-4" aria-hidden="true" /> Add reason</Button>
          </form>
        ) : <div className="mt-4"><Notice tone="blue">Only an Admin can edit loss reasons.</Notice></div>}
      </Card>
      <Card className="overflow-hidden xl:col-span-7">
        <div className="border-b border-line px-5 py-4 sm:px-6"><h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Current reasons</h2></div>
        <ul className="divide-y divide-line">
          {reasons.map((reason) => (
            <li key={reason.id} className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center">
              {canManage ? (
                <>
                  <input aria-label={`Label for loss reason ${reason.label}`} className="dash-input flex-1" value={drafts[reason.id] ?? reason.label} onChange={(event) => setDrafts({ ...drafts, [reason.id]: event.target.value })} />
                  <div className="flex items-center gap-2">
                    <Button variant="outline" disabled={saving === reason.id || (drafts[reason.id] ?? reason.label).trim() === reason.label} onClick={() => save(reason, { label: (drafts[reason.id] ?? reason.label).trim() })}>Save</Button>
                    <Button variant={reason.isActive ? 'ghost' : 'outline'} disabled={saving === reason.id} onClick={() => save(reason, { isActive: !reason.isActive })}>{reason.isActive ? 'Disable' : 'Enable'}</Button>
                  </div>
                </>
              ) : (
                <>
                  <span className="flex-1 text-sm text-ink">{reason.label}</span>
                  <Badge tone={reason.isActive ? 'green' : 'neutral'}>{reason.isActive ? 'Active' : 'Disabled'}</Badge>
                </>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
