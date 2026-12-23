import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowUpRight, Plus, Search, X } from 'lucide-react'
import { PROJECT_STAGE_LABELS } from '@mmc/shared'
import { ApiError, apiFetch } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatDate } from '../lib/format'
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
} from '../components/ui'

export function ClientsPage() {
  const { can } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)

  const query = useQuery({
    queryKey: ['clients', appliedSearch],
    queryFn: () => apiFetch(`/clients?limit=100${appliedSearch ? `&search=${encodeURIComponent(appliedSearch)}` : ''}`),
  })

  const clients: any[] = query.data?.items ?? []

  function handleSearch(event: FormEvent) {
    event.preventDefault()
    setAppliedSearch(search.trim())
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Client records"
        title="Clients and contacts."
        description="One record per client, with repeat projects and contact details kept together."
        actions={
          can('clients.edit') ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" /> New client
            </Button>
          ) : null
        }
      />
      <Card className="p-4">
        <form onSubmit={handleSearch} className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-steel" aria-hidden="true" />
            <input
              className="dash-input pl-9"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search client name, email, phone, or address"
              aria-label="Search clients"
            />
          </div>
          <Button type="submit" variant="outline">Search</Button>
          {appliedSearch && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setSearch('')
                setAppliedSearch('')
              }}
            >
              Clear
            </Button>
          )}
        </form>
      </Card>

      {query.isLoading ? (
        <LoadingState label="Loading clients..." />
      ) : query.isError ? (
        <ErrorState
          message={query.error instanceof ApiError ? query.error.message : 'Could not load clients.'}
          onRetry={() => query.refetch()}
        />
      ) : clients.length === 0 ? (
        <EmptyState
          title={appliedSearch ? 'No clients match that search' : 'No clients yet'}
          description="Clients are created when a lead is converted to a project, or you can add one manually here."
          action={can('clients.edit') ? <Button onClick={() => setCreateOpen(true)}>Add a client</Button> : undefined}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {clients.map((client) => (
            <Link
              key={client.id}
              to={`/admin/clients/${client.id}`}
              className="group rounded-xl border border-line bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-blue/35 hover:shadow-lift"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-display text-2xl font-bold uppercase leading-none text-ink group-hover:text-blue">
                    {client.name}
                  </p>
                  <p className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-steel">
                    {client.type === 'individual' ? 'Individual' : 'Company'}
                  </p>
                </div>
                <ArrowUpRight className="h-4 w-4 text-steel group-hover:text-blue" aria-hidden="true" />
              </div>
              <div className="mt-4 space-y-1 text-sm text-steel">
                {client.email && <p className="break-all">{client.email}</p>}
                {client.phone && <p>{client.phone}</p>}
                {client.address && <p className="line-clamp-2">{client.address}</p>}
              </div>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
                <Badge tone="blue">{client.activeProjectCount} active</Badge>
                <Badge tone="neutral">{client.projectCount} total project{client.projectCount === 1 ? '' : 's'}</Badge>
                <Badge tone="neutral">{client.contacts.length} contact{client.contacts.length === 1 ? '' : 's'}</Badge>
              </div>
            </Link>
          ))}
        </div>
      )}

      {createOpen && (
        <CreateClientModal
          onClose={() => setCreateOpen(false)}
          onCreated={(id) => {
            queryClient.invalidateQueries({ queryKey: ['clients'] })
            setCreateOpen(false)
            navigate(`/admin/clients/${id}`)
          }}
        />
      )}
    </div>
  )
}

function CreateClientModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState('')
  const [type, setType] = useState('company')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setErrors({})
    setSaving(true)
    try {
      const data = await apiFetch('/clients', {
        method: 'POST',
        body: { name: name.trim(), type, email: email.trim(), phone: phone.trim(), address: address.trim() },
      })
      onCreated(data.client.id)
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.message)
        setErrors(caught.fields)
      } else setError('Could not create the client.')
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={onClose} title="New client" description="Create a client record before a manual project or link work from a converted lead.">
      <form onSubmit={submit} className="space-y-4">
        {error && <Notice tone="red">{error}</Notice>}
        <Field id="client-name" label="Client name" error={errors.name} required>
          <input id="client-name" className="dash-input" value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field id="client-type" label="Type">
          <select id="client-type" className="dash-input" value={type} onChange={(event) => setType(event.target.value)}>
            <option value="company">Company</option>
            <option value="individual">Individual</option>
          </select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="client-email" label="Email" error={errors.email}>
            <input id="client-email" type="email" className="dash-input" value={email} onChange={(event) => setEmail(event.target.value)} />
          </Field>
          <Field id="client-phone" label="Phone" error={errors.phone}>
            <input id="client-phone" type="tel" className="dash-input" value={phone} onChange={(event) => setPhone(event.target.value)} />
          </Field>
        </div>
        <Field id="client-address" label="Address" error={errors.address}>
          <textarea id="client-address" rows={2} className="dash-input" value={address} onChange={(event) => setAddress(event.target.value)} />
        </Field>
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save client'}</Button>
        </div>
      </form>
    </Modal>
  )
}

export function ClientDetailPage() {
  const { id = '' } = useParams()
  const queryClient = useQueryClient()
  const { can } = useAuth()
  const [editing, setEditing] = useState(false)

  const query = useQuery({
    queryKey: ['client', id],
    queryFn: () => apiFetch(`/clients/${id}`),
    enabled: Boolean(id),
  })

  if (query.isLoading) return <LoadingState label="Loading client..." />
  if (query.isError || !query.data) {
    return (
      <div className="space-y-4">
        <Link to="/admin/clients" className="inline-flex items-center gap-2 text-sm font-semibold text-blue">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to clients
        </Link>
        <ErrorState message={query.error instanceof ApiError ? query.error.message : 'Could not load this client.'} onRetry={() => query.refetch()} />
      </div>
    )
  }

  const { client, projects } = query.data

  return (
    <div className="space-y-5">
      <Link to="/admin/clients" className="inline-flex items-center gap-2 text-sm font-semibold text-blue hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to clients
      </Link>

      <div className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5 shadow-card sm:p-6 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="blue">{client.type === 'individual' ? 'Individual' : 'Company'}</Badge>
            <Badge tone="neutral">{client.projectCount} project{client.projectCount === 1 ? '' : 's'}</Badge>
          </div>
          <h1 className="mt-3 font-display text-4xl font-extrabold uppercase leading-none text-ink sm:text-5xl">{client.name}</h1>
          <p className="mt-2 text-sm text-steel">Client since {formatDate(client.createdAt)}</p>
        </div>
        {can('clients.edit') && (
          <Button variant="outline" onClick={() => setEditing((value) => !value)}>
            {editing ? 'Close editor' : 'Edit client'}
          </Button>
        )}
      </div>

      <div className="grid gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-5">
          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Contact details</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div><dt className="text-xs font-bold uppercase tracking-[0.12em] text-steel">Email</dt><dd className="mt-1 break-all text-ink">{client.email || 'Not set'}</dd></div>
              <div><dt className="text-xs font-bold uppercase tracking-[0.12em] text-steel">Phone</dt><dd className="mt-1 text-ink">{client.phone || 'Not set'}</dd></div>
              <div><dt className="text-xs font-bold uppercase tracking-[0.12em] text-steel">Address</dt><dd className="mt-1 whitespace-pre-line text-ink">{client.address || 'Not set'}</dd></div>
            </dl>
            <div className="mt-6 border-t border-line pt-4">
              <h3 className="font-display text-xl font-bold uppercase text-ink">Contacts</h3>
              {client.contacts.length === 0 ? (
                <p className="mt-2 text-sm text-steel">No additional contacts recorded.</p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {client.contacts.map((contact: any) => (
                    <li key={contact.id} className="rounded-lg border border-line bg-canvas/50 p-3 text-sm">
                      <p className="font-semibold text-ink">{contact.name}</p>
                      {contact.role && <p className="text-xs text-steel">{contact.role}</p>}
                      <p className="mt-1 break-all text-xs text-steel">{[contact.email, contact.phone].filter(Boolean).join(' · ') || 'No contact details'}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>
        <div className="space-y-5 xl:col-span-7">
          {editing && (
            <ClientEditForm
              key={client.updatedAt}
              client={client}
              onCancel={() => setEditing(false)}
              onSaved={() => {
                setEditing(false)
                queryClient.invalidateQueries({ queryKey: ['client', id] })
                queryClient.invalidateQueries({ queryKey: ['clients'] })
              }}
            />
          )}
          <Card className="p-5 sm:p-6">
            <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Projects</h2>
            {projects.length === 0 ? (
              <p className="mt-3 text-sm text-steel">No projects are linked to this client yet.</p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {projects.map((project: any) => (
                  <li key={project.id}>
                    <Link to={`/admin/projects/${project.id}`} className="group flex items-start justify-between gap-4 rounded-lg border border-line p-4 transition hover:border-blue/35 hover:bg-blue/5">
                      <div>
                        <p className="font-semibold text-ink group-hover:text-blue">{project.title}</p>
                        <p className="mt-1 text-xs text-steel">
                          {project.code} · {project.location} {project.managerName ? `· ${project.managerName}` : ''}
                        </p>
                      </div>
                      <Badge tone="blue">{PROJECT_STAGE_LABELS[project.stage as keyof typeof PROJECT_STAGE_LABELS] ?? project.stage}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

function ClientEditForm({ client, onCancel, onSaved }: { client: any; onCancel: () => void; onSaved: () => void }) {
  const [name, setName] = useState(client.name)
  const [type, setType] = useState(client.type)
  const [email, setEmail] = useState(client.email ?? '')
  const [phone, setPhone] = useState(client.phone ?? '')
  const [address, setAddress] = useState(client.address ?? '')
  const [contacts, setContacts] = useState<any[]>(client.contacts ?? [])
  const [error, setError] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  function updateContact(index: number, field: string, value: string) {
    setContacts((previous) => previous.map((contact, position) => (position === index ? { ...contact, [field]: value } : contact)))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setErrors({})
    setSaving(true)
    try {
      await apiFetch(`/clients/${client.id}`, {
        method: 'PATCH',
        body: {
          name: name.trim(),
          type,
          email: email.trim() || null,
          phone: phone.trim(),
          address: address.trim(),
          contacts: contacts.map((contact) => ({
            ...(contact.id ? { _id: contact.id } : {}),
            name: contact.name.trim(),
            role: contact.role?.trim() ?? '',
            email: contact.email?.trim() ?? '',
            phone: contact.phone?.trim() ?? '',
          })),
        },
      })
      onSaved()
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.message)
        setErrors(caught.fields)
      } else setError('Could not update the client.')
      setSaving(false)
    }
  }

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="font-display text-2xl font-bold uppercase leading-none text-ink">Edit client</h2>
      <form onSubmit={submit} className="mt-4 space-y-4">
        {error && <Notice tone="red">{error}</Notice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="edit-client-name" label="Client name" error={errors.name} required>
            <input id="edit-client-name" className="dash-input" value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field id="edit-client-type" label="Type">
            <select id="edit-client-type" className="dash-input" value={type} onChange={(event) => setType(event.target.value)}>
              <option value="company">Company</option>
              <option value="individual">Individual</option>
            </select>
          </Field>
          <Field id="edit-client-email" label="Email" error={errors.email}>
            <input id="edit-client-email" type="email" className="dash-input" value={email} onChange={(event) => setEmail(event.target.value)} />
          </Field>
          <Field id="edit-client-phone" label="Phone" error={errors.phone}>
            <input id="edit-client-phone" type="tel" className="dash-input" value={phone} onChange={(event) => setPhone(event.target.value)} />
          </Field>
          <Field id="edit-client-address" label="Address" error={errors.address} className="sm:col-span-2">
            <textarea id="edit-client-address" rows={2} className="dash-input" value={address} onChange={(event) => setAddress(event.target.value)} />
          </Field>
        </div>
        <div>
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-display text-xl font-bold uppercase text-ink">Contacts</h3>
            <Button type="button" variant="outline" onClick={() => setContacts((previous) => [...previous, { name: '', role: '', email: '', phone: '' }])}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add contact
            </Button>
          </div>
          <div className="mt-3 space-y-3">
            {contacts.map((contact, index) => (
              <div key={contact.id ?? `new-${index}`} className="rounded-lg border border-line bg-canvas/40 p-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id={`contact-name-${index}`} label="Name" required>
                    <input id={`contact-name-${index}`} className="dash-input" value={contact.name} onChange={(event) => updateContact(index, 'name', event.target.value)} />
                  </Field>
                  <Field id={`contact-role-${index}`} label="Role">
                    <input id={`contact-role-${index}`} className="dash-input" value={contact.role ?? ''} onChange={(event) => updateContact(index, 'role', event.target.value)} />
                  </Field>
                  <Field id={`contact-email-${index}`} label="Email">
                    <input id={`contact-email-${index}`} type="email" className="dash-input" value={contact.email ?? ''} onChange={(event) => updateContact(index, 'email', event.target.value)} />
                  </Field>
                  <Field id={`contact-phone-${index}`} label="Phone">
                    <input id={`contact-phone-${index}`} className="dash-input" value={contact.phone ?? ''} onChange={(event) => updateContact(index, 'phone', event.target.value)} />
                  </Field>
                </div>
                <button type="button" onClick={() => setContacts((previous) => previous.filter((_, position) => position !== index))} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline">
                  <X className="h-3.5 w-3.5" aria-hidden="true" /> Remove contact
                </button>
              </div>
            ))}
          </div>
        </div>
        {errors.contacts && <p className="text-xs font-medium text-red-700">{errors.contacts}</p>}
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save client'}</Button>
        </div>
      </form>
    </Card>
  )
}
