import { useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ACTIVITY_TYPES,
  ACTIVITY_TYPE_LABELS,
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  formatCentavos,
  type ActivityType,
  type LeadStatus,
} from '@mmc/shared'
import { apiFetch, ApiError } from '@/api/client'
import type {
  LeadDetailResponse,
  LossReason,
  UserOption,
} from '@/api/types'
import { useAuth } from '@/auth/AuthContext'
import {
  Badge,
  Button,
  Card,
  ErrorState,
  Field,
  LoadingState,
  ModalSheet,
  Screen,
  SectionTitle,
  styles as uiStyles,
} from '@/components/ui'
import { formatDateTime } from '@/lib/format'
import {
  leadStatusLabel,
  leadStatusTone,
  simplifyStatusText,
} from '@/lib/leadStatus'
import { colors, shadows } from '@/theme/colors'

type FollowUpChoice = 'today' | 'tomorrow' | 'three_days' | 'next_week' | 'clear'

const FOLLOW_UP_CHOICES: Array<{ key: FollowUpChoice; label: string }> = [
  { key: 'today', label: 'Later today' },
  { key: 'tomorrow', label: 'Tomorrow 9:00 AM' },
  { key: 'three_days', label: 'In 3 days' },
  { key: 'next_week', label: 'Next week' },
  { key: 'clear', label: 'Remove follow-up' },
]

function followUpValue(choice: FollowUpChoice): string | null {
  if (choice === 'clear') return null
  const date = new Date()
  if (choice === 'today') {
    date.setHours(date.getHours() + 3)
    return date.toISOString()
  }
  const days = choice === 'tomorrow' ? 1 : choice === 'three_days' ? 3 : 7
  date.setDate(date.getDate() + days)
  date.setHours(9, 0, 0, 0)
  return date.toISOString()
}

function timelineTimestamp(item: { occurredAt?: string; createdAt?: string; changedAt?: string }) {
  return item.occurredAt ?? item.changedAt ?? item.createdAt ?? ''
}

export default function LeadDetailScreen() {
  const params = useLocalSearchParams<{ id?: string }>()
  const id = String(params.id ?? '')
  const router = useRouter()
  const queryClient = useQueryClient()
  const { user, can } = useAuth()
  const canEdit = can('leads.edit')
  const canManage = user?.role === 'admin' || user?.role === 'manager'

  const [refreshing, setRefreshing] = useState(false)
  const [activityOpen, setActivityOpen] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [followUpOpen, setFollowUpOpen] = useState(false)
  const [assignOpen, setAssignOpen] = useState(false)

  const query = useQuery({
    queryKey: ['mobile-lead', id],
    queryFn: () => apiFetch<LeadDetailResponse>(`/leads/${id}`),
    enabled: Boolean(id),
  })

  const usersQuery = useQuery({
    queryKey: ['mobile-users-options'],
    queryFn: () => apiFetch<UserOption[]>('/users/options'),
    enabled: canManage && assignOpen,
  })

  const lossReasonsQuery = useQuery({
    queryKey: ['mobile-loss-reasons'],
    queryFn: () => apiFetch<LossReason[]>('/loss-reasons'),
    enabled: Boolean(query.data) && statusOpen,
  })

  const detail = query.data
  const lead = detail?.lead

  const timeline = useMemo(() => {
    if (!detail) return []
    const activities = detail.activities.map((activity) => ({
      kind: 'activity' as const,
      id: `a-${activity.id}`,
      timestamp: activity.occurredAt,
      title: activity.typeLabel,
      body: activity.body,
      meta: activity.actorName,
      outcome: activity.outcome,
    }))
    const statuses = detail.statusHistory.map((entry) => ({
      kind: 'status' as const,
      id: `s-${entry.id}`,
      timestamp: entry.changedAt,
      title: simplifyStatusText(
        entry.fromStatusLabel
          ? `${entry.fromStatusLabel} → ${entry.toStatusLabel}`
          : `Status set to ${entry.toStatusLabel}`,
      ),
      body: entry.note,
      meta: entry.changedByName,
      outcome: '',
    }))
    return [...activities, ...statuses].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    )
  }, [detail])

  async function refreshAll() {
    await queryClient.invalidateQueries({ queryKey: ['mobile-lead', id] })
    void queryClient.invalidateQueries({ queryKey: ['mobile-leads'] })
    void queryClient.invalidateQueries({ queryKey: ['mobile-home'] })
  }

  async function onRefresh() {
    setRefreshing(true)
    try {
      await refreshAll()
    } finally {
      setRefreshing(false)
    }
  }

  function openPhone(phone: string) {
    const cleaned = phone.replace(/[^\d+]/g, '')
    if (!cleaned) return
    void Linking.openURL(`tel:${cleaned}`).catch(() =>
      Alert.alert('Could not open the phone app', phone),
    )
  }

  function openEmail(email: string) {
    if (!email) return
    void Linking.openURL(`mailto:${email}`).catch(() =>
      Alert.alert('Could not open email app', email),
    )
  }

  if (query.isLoading) {
    return (
      <Screen>
        <DetailTopBar onBack={() => router.back()} />
        <LoadingState label="Loading quote request..." />
      </Screen>
    )
  }

  if (query.isError || !lead || !detail) {
    return (
      <Screen>
        <DetailTopBar onBack={() => router.back()} />
        <View style={styles.padded}>
          <ErrorState
            message={
              query.error instanceof ApiError
                ? query.error.message
                : 'Could not load this quote request.'
            }
            onRetry={() => void query.refetch()}
          />
        </View>
      </Screen>
    )
  }

  const allowedStatuses = LEAD_STATUSES.filter((status) =>
    canManage ? true : !['won', 'lost', 'archived'].includes(status),
  )

  return (
    <Screen>
      <DetailTopBar onBack={() => router.back()} title="Quote request" />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={colors.blue}
          />
        }
      >
        <Card style={styles.headerCard}>
          <View style={styles.headerTop}>
            <Text style={styles.leadName}>{lead.fullName}</Text>
            <Badge
              tone={leadStatusTone(lead.status)}
              label={leadStatusLabel(lead.status, lead.statusLabel)}
            />
          </View>
          <Text style={styles.serviceLine}>
            {lead.serviceLabel} · {lead.location}
          </Text>
          <Text style={styles.headerMeta}>
            {lead.sourceLabel} · {formatDateTime(lead.createdAt)}
          </Text>
          {lead.message ? (
            <View style={styles.messageBox}>
              <Text style={styles.messageText}>{lead.message}</Text>
            </View>
          ) : null}
        </Card>

        <SectionTitle title="Contact" />
        <Card style={styles.sectionCard}>
          <ContactRow
            icon="call-outline"
            label="Phone"
            value={lead.phone}
            actionLabel="Call"
            onAction={() => openPhone(lead.phone)}
          />
          <ContactRow
            icon="mail-outline"
            label="Email"
            value={lead.email}
            actionLabel="Email"
            onAction={() => openEmail(lead.email)}
          />
          <View style={styles.infoRow}>
            <Ionicons name="location-outline" size={17} color={colors.blue} />
            <View style={{ flex: 1 }}>
              <Text style={styles.infoLabel}>Project location</Text>
              <Text style={styles.infoValue}>{lead.location}</Text>
            </View>
          </View>
        </Card>

        <SectionTitle title="Request details" />
        <Card style={styles.sectionCard}>
          <InfoRow label="Assigned to" value={lead.assigneeName ?? 'Not assigned'} />
          <InfoRow
            label="Next follow-up"
            value={formatDateTime(lead.nextFollowUpAt, 'No follow-up set')}
            danger={
              Boolean(
                lead.nextFollowUpAt &&
                  new Date(lead.nextFollowUpAt).getTime() < Date.now() &&
                  !['won', 'lost', 'archived'].includes(lead.status),
              )
            }
          />
          {lead.estimatedValueCentavos !== null ? (
            <InfoRow
              label="Estimated amount"
              value={formatCentavos(lead.estimatedValueCentavos)}
            />
          ) : null}
          {lead.status === 'lost' && lead.lostReasonLabel ? (
            <InfoRow label="Why it was lost" value={lead.lostReasonLabel} />
          ) : null}
          {detail.relatedProject ? (
            <InfoRow
              label="Project created"
              value={`${detail.relatedProject.code} · ${detail.relatedProject.title}`}
            />
          ) : null}
          {lead.source === 'website' || lead.utmSource || lead.utmCampaign ? (
            <InfoRow
              label="Where it came from"
              value={[
                lead.utmSource ? `Source: ${lead.utmSource}` : '',
                lead.utmMedium ? `Ad type: ${lead.utmMedium}` : '',
                lead.utmCampaign ? `Campaign: ${lead.utmCampaign}` : '',
                lead.landingPath ? `Page: ${lead.landingPath}` : '',
              ]
                .filter(Boolean)
                .join(' · ') || 'Website form'}
            />
          ) : null}
        </Card>

        {canEdit ? (
          <>
            <SectionTitle title="Actions" />
            <View style={styles.actionGrid}>
              <ActionButton
                icon="create-outline"
                label="Add Note or Call"
                onPress={() => setActivityOpen(true)}
              />
              <ActionButton
                icon="flag-outline"
                label="Change Status"
                onPress={() => setStatusOpen(true)}
              />
              <ActionButton
                icon="calendar-outline"
                label="Set Follow-up"
                onPress={() => setFollowUpOpen(true)}
              />
              {canManage ? (
                <ActionButton
                  icon="person-add-outline"
                  label="Assign Staff"
                  onPress={() => setAssignOpen(true)}
                />
              ) : null}
            </View>
          </>
        ) : null}

        <SectionTitle title="History" />
        <Card style={styles.timelineCard}>
          {timeline.length === 0 ? (
            <Text style={styles.emptyTimeline}>No history yet.</Text>
          ) : (
            timeline.map((item, index) => (
              <View
                key={item.id}
                style={[styles.timelineRow, index > 0 && styles.timelineRowBorder]}
              >
                <View
                  style={[
                    styles.timelineIcon,
                    item.kind === 'status' ? styles.timelineIconStatus : styles.timelineIconActivity,
                  ]}
                >
                  <Ionicons
                    name={
                      item.kind === 'status'
                        ? 'git-branch-outline'
                        : 'chatbubble-ellipses-outline'
                    }
                    size={14}
                    color={item.kind === 'status' ? colors.blue : colors.ink}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.timelineTitle}>{item.title}</Text>
                  <Text style={styles.timelineMeta}>
                    {item.meta} · {formatDateTime(item.timestamp)}
                  </Text>
                  {item.outcome ? (
                    <Text style={styles.timelineOutcome}>Result: {item.outcome}</Text>
                  ) : null}
                  {item.body ? <Text style={styles.timelineBody}>{item.body}</Text> : null}
                </View>
              </View>
            ))
          )}
        </Card>
      </ScrollView>

      {activityOpen ? (
        <LogActivityModal
          visible
          onClose={() => setActivityOpen(false)}
          leadId={id}
          onSaved={refreshAll}
        />
      ) : null}
      {statusOpen ? (
        <StatusModal
          visible
          onClose={() => setStatusOpen(false)}
          leadId={id}
          currentStatus={lead.status as LeadStatus}
          allowedStatuses={allowedStatuses}
          lossReasons={lossReasonsQuery.data ?? []}
          loadingReasons={lossReasonsQuery.isLoading}
          onSaved={refreshAll}
        />
      ) : null}
      {followUpOpen ? (
        <FollowUpModal
          visible
          onClose={() => setFollowUpOpen(false)}
          leadId={id}
          onSaved={refreshAll}
        />
      ) : null}
      {assignOpen ? (
        <AssignModal
          visible
          onClose={() => setAssignOpen(false)}
          leadId={id}
          currentAssigneeId={lead.assigneeId}
          users={usersQuery.data ?? []}
          loadingUsers={usersQuery.isLoading}
          onSaved={refreshAll}
        />
      ) : null}
    </Screen>
  )
}

function DetailTopBar({ onBack, title }: { onBack: () => void; title?: string }) {
  return (
    <View style={styles.topBar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go back"
        onPress={onBack}
        style={styles.backButton}
      >
        <Ionicons name="chevron-back" size={22} color={colors.ink} />
      </Pressable>
      <Text style={styles.topBarTitle} numberOfLines={1}>
        {title ?? 'MMC Ops'}
      </Text>
      <View style={{ width: 40 }} />
    </View>
  )
}

function ContactRow({
  icon,
  label,
  value,
  actionLabel,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap
  label: string
  value: string
  actionLabel: string
  onAction: () => void
}) {
  return (
    <View style={styles.infoRow}>
      <Ionicons name={icon} size={17} color={colors.blue} />
      <View style={{ flex: 1 }}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
      <Pressable onPress={onAction} style={styles.inlineAction}>
        <Text style={styles.inlineActionText}>{actionLabel}</Text>
      </Pressable>
    </View>
  )
}

function InfoRow({
  label,
  value,
  danger = false,
}: {
  label: string
  value: string
  danger?: boolean
}) {
  return (
    <View style={styles.infoRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={[styles.infoValue, danger && { color: colors.danger, fontWeight: '800' }]}>
          {value}
        </Text>
      </View>
    </View>
  )
}

function ActionButton({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap
  label: string
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.actionButton, pressed && { opacity: 0.82 }]}
    >
      <View style={styles.actionIcon}>
        <Ionicons name={icon} size={18} color={colors.ink} />
      </View>
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  )
}

function LogActivityModal({
  visible,
  onClose,
  leadId,
  onSaved,
}: {
  visible: boolean
  onClose: () => void
  leadId: string
  onSaved: () => Promise<void>
}) {
  const [type, setType] = useState<ActivityType>('call')
  const [body, setBody] = useState('')
  const [outcome, setOutcome] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit() {
    if (!body.trim()) {
      setError('Add a note or result first.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await apiFetch(`/leads/${leadId}/activities`, {
        method: 'POST',
        body: {
          type,
          body: body.trim(),
          outcome: outcome.trim() || undefined,
        },
      })
      await onSaved()
      setType('call')
      setBody('')
      setOutcome('')
      onClose()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalSheet visible={visible} title="Add note or call" onClose={onClose}>
      <Text style={uiStyles.fieldLabel}>Type</Text>
      <View style={styles.typeChipRow}>
        {ACTIVITY_TYPES.map((item) => {
          const active = type === item
          return (
            <Pressable
              key={item}
              onPress={() => setType(item)}
              style={[styles.typeChip, active && styles.typeChipActive]}
            >
              <Text style={[styles.typeChipText, active && styles.typeChipTextActive]}>
                {ACTIVITY_TYPE_LABELS[item]}
              </Text>
            </Pressable>
          )
        })}
      </View>
      <Field
        label="Notes"
        value={body}
        onChangeText={setBody}
        placeholder="What happened?"
        multiline
        numberOfLines={4}
        style={{ marginTop: 12 }}
        inputStyle={{ minHeight: 96, textAlignVertical: 'top' }}
      />
      <Field
        label="Result (optional)"
        value={outcome}
        onChangeText={setOutcome}
        placeholder="e.g. Interested, send estimate"
        style={{ marginTop: 12 }}
      />
      {error ? <Text style={styles.modalError}>{error}</Text> : null}
      <View style={styles.modalActions}>
        <Button label="Cancel" variant="ghost" onPress={onClose} style={{ flex: 1 }} />
        <Button label="Save" loading={saving} onPress={() => void submit()} style={{ flex: 1 }} />
      </View>
    </ModalSheet>
  )
}

function StatusModal({
  visible,
  onClose,
  leadId,
  currentStatus,
  allowedStatuses,
  lossReasons,
  loadingReasons,
  onSaved,
}: {
  visible: boolean
  onClose: () => void
  leadId: string
  currentStatus: LeadStatus
  allowedStatuses: readonly LeadStatus[]
  lossReasons: LossReason[]
  loadingReasons: boolean
  onSaved: () => Promise<void>
}) {
  const [status, setStatus] = useState<LeadStatus>(currentStatus)
  const [lostReasonId, setLostReasonId] = useState('')
  const [lostNote, setLostNote] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit() {
    if (status === currentStatus) {
      setError('Choose a different status.')
      return
    }
    if (status === 'lost' && !lostReasonId) {
      setError('Choose a reason before marking this request as Lost.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await apiFetch(`/leads/${leadId}`, {
        method: 'PATCH',
        body: {
          status,
          ...(status === 'lost'
            ? {
                lostReasonId,
                ...(lostNote.trim() ? { lostNote: lostNote.trim() } : {}),
              }
            : {}),
        },
      })
      await onSaved()
      onClose()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not save the status.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalSheet visible={visible} title="Change status" onClose={onClose}>
      <ScrollView style={{ maxHeight: 420 }}>
        <View style={styles.statusList}>
          {allowedStatuses.map((item) => {
            const active = status === item
            const isCurrent = currentStatus === item
            return (
              <Pressable
                key={item}
                onPress={() => setStatus(item)}
                style={[styles.statusOption, active && styles.statusOptionActive]}
              >
                <Text style={[styles.statusOptionText, active && styles.statusOptionTextActive]}>
                  {leadStatusLabel(item, LEAD_STATUS_LABELS[item])}
                  {isCurrent ? ' (current)' : ''}
                </Text>
                {active ? <Ionicons name="checkmark-circle" size={18} color={colors.blue} /> : null}
              </Pressable>
            )
          })}
        </View>

        {status === 'lost' ? (
          <View style={{ marginTop: 12 }}>
            <Text style={uiStyles.fieldLabel}>Why was it lost?</Text>
            {loadingReasons ? (
              <ActivityIndicator color={colors.blue} />
            ) : (
              <View style={styles.typeChipRow}>
                {lossReasons.map((reason) => {
                  const active = lostReasonId === reason.id
                  return (
                    <Pressable
                      key={reason.id}
                      onPress={() => setLostReasonId(reason.id)}
                      style={[styles.typeChip, active && styles.typeChipActive]}
                    >
                      <Text style={[styles.typeChipText, active && styles.typeChipTextActive]}>
                        {reason.label}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            )}
            <Field
              label="Notes (optional)"
              value={lostNote}
              onChangeText={setLostNote}
              placeholder="Anything else to remember"
              style={{ marginTop: 12 }}
            />
          </View>
        ) : null}
      </ScrollView>
      {error ? <Text style={styles.modalError}>{error}</Text> : null}
      <View style={styles.modalActions}>
        <Button label="Cancel" variant="ghost" onPress={onClose} style={{ flex: 1 }} />
        <Button label="Save" loading={saving} onPress={() => void submit()} style={{ flex: 1 }} />
      </View>
    </ModalSheet>
  )
}

function FollowUpModal({
  visible,
  onClose,
  leadId,
  onSaved,
}: {
  visible: boolean
  onClose: () => void
  leadId: string
  onSaved: () => Promise<void>
}) {
  const [choice, setChoice] = useState<FollowUpChoice>('tomorrow')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit() {
    setSaving(true)
    setError('')
    try {
      await apiFetch(`/leads/${leadId}`, {
        method: 'PATCH',
        body: { nextFollowUpAt: followUpValue(choice) },
      })
      await onSaved()
      onClose()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not save the follow-up.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalSheet visible={visible} title="Set next follow-up" onClose={onClose}>
      <View style={styles.statusList}>
        {FOLLOW_UP_CHOICES.map((option) => {
          const active = choice === option.key
          return (
            <Pressable
              key={option.key}
              onPress={() => setChoice(option.key)}
              style={[styles.statusOption, active && styles.statusOptionActive]}
            >
              <Text style={[styles.statusOptionText, active && styles.statusOptionTextActive]}>
                {option.label}
              </Text>
              {active ? <Ionicons name="checkmark-circle" size={18} color={colors.blue} /> : null}
            </Pressable>
          )
        })}
      </View>
      {error ? <Text style={styles.modalError}>{error}</Text> : null}
      <View style={styles.modalActions}>
        <Button label="Cancel" variant="ghost" onPress={onClose} style={{ flex: 1 }} />
        <Button label="Save" loading={saving} onPress={() => void submit()} style={{ flex: 1 }} />
      </View>
    </ModalSheet>
  )
}

function AssignModal({
  visible,
  onClose,
  leadId,
  currentAssigneeId,
  users,
  loadingUsers,
  onSaved,
}: {
  visible: boolean
  onClose: () => void
  leadId: string
  currentAssigneeId: string | null
  users: UserOption[]
  loadingUsers: boolean
  onSaved: () => Promise<void>
}) {
  const [assigneeId, setAssigneeId] = useState(currentAssigneeId ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit() {
    setSaving(true)
    setError('')
    try {
      await apiFetch(`/leads/${leadId}`, {
        method: 'PATCH',
        body: { assigneeId: assigneeId || null },
      })
      await onSaved()
      onClose()
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not save the assignment.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalSheet visible={visible} title="Assign request" onClose={onClose}>
      {loadingUsers ? (
        <ActivityIndicator color={colors.blue} />
      ) : (
        <ScrollView style={{ maxHeight: 360 }}>
          <View style={styles.statusList}>
            <Pressable
              onPress={() => setAssigneeId('')}
              style={[styles.statusOption, assigneeId === '' && styles.statusOptionActive]}
            >
              <Text
                style={[styles.statusOptionText, assigneeId === '' && styles.statusOptionTextActive]}
              >
                Not assigned
              </Text>
              {assigneeId === '' ? (
                <Ionicons name="checkmark-circle" size={18} color={colors.blue} />
              ) : null}
            </Pressable>
            {users.map((item) => {
              const active = assigneeId === item.id
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setAssigneeId(item.id)}
                  style={[styles.statusOption, active && styles.statusOptionActive]}
                >
                  <Text style={[styles.statusOptionText, active && styles.statusOptionTextActive]}>
                    {item.fullName}
                  </Text>
                  {active ? <Ionicons name="checkmark-circle" size={18} color={colors.blue} /> : null}
                </Pressable>
              )
            })}
          </View>
        </ScrollView>
      )}
      {error ? <Text style={styles.modalError}>{error}</Text> : null}
      <View style={styles.modalActions}>
        <Button label="Cancel" variant="ghost" onPress={onClose} style={{ flex: 1 }} />
        <Button label="Save" loading={saving} onPress={() => void submit()} style={{ flex: 1 }} />
      </View>
    </ModalSheet>
  )
}

const styles = StyleSheet.create({
  padded: { paddingHorizontal: 16 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: colors.ink,
  },
  content: { paddingHorizontal: 16, paddingBottom: 40 },
  headerCard: { marginBottom: 20 },
  headerTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  leadName: { flex: 1, fontSize: 22, fontWeight: '900', color: colors.ink },
  serviceLine: { marginTop: 4, fontSize: 14, fontWeight: '700', color: colors.blueDeep },
  headerMeta: { marginTop: 4, fontSize: 12, color: colors.steel },
  messageBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.canvas,
  },
  messageText: { fontSize: 14, lineHeight: 20, color: colors.ink },
  sectionCard: { marginBottom: 20, gap: 12 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  infoLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.steel,
  },
  infoValue: { marginTop: 2, fontSize: 14, color: colors.ink, fontWeight: '600', lineHeight: 20 },
  inlineAction: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.canvas,
  },
  inlineActionText: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: colors.blue,
  },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  actionButton: {
    width: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 12,
    ...shadows.card,
  },
  actionIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    flex: 1,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: colors.ink,
  },
  timelineCard: { marginBottom: 20, paddingVertical: 4 },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 11,
  },
  timelineRowBorder: { borderTopWidth: 1, borderTopColor: 'rgba(9,26,42,0.07)' },
  timelineIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineIconStatus: { backgroundColor: 'rgba(11,92,173,0.10)' },
  timelineIconActivity: { backgroundColor: 'rgba(244,197,66,0.28)' },
  timelineTitle: { fontSize: 13, fontWeight: '800', color: colors.ink },
  timelineMeta: { marginTop: 2, fontSize: 11, color: colors.steel },
  timelineOutcome: { marginTop: 5, fontSize: 12, fontWeight: '700', color: colors.blueDeep },
  timelineBody: { marginTop: 4, fontSize: 13, lineHeight: 19, color: colors.steel },
  emptyTimeline: { fontSize: 13, color: colors.steel, paddingVertical: 8 },
  typeChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  typeChipActive: { backgroundColor: colors.gold, borderColor: colors.gold },
  typeChipText: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: colors.steel,
  },
  typeChipTextActive: { color: colors.ink },
  modalError: { marginTop: 12, fontSize: 13, color: colors.danger, fontWeight: '600' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  statusList: { gap: 8 },
  statusOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 13,
    paddingVertical: 12,
  },
  statusOptionActive: { borderColor: colors.blue, backgroundColor: 'rgba(11,92,173,0.06)' },
  statusOptionText: { fontSize: 14, fontWeight: '600', color: colors.steel },
  statusOptionTextActive: { color: colors.ink, fontWeight: '800' },
})
