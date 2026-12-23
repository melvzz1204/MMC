import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { LeadSummary } from '@/api/types'
import { Badge } from '@/components/ui'
import { formatPesos, relativeTime } from '@/lib/format'
import { leadStatusLabel, leadStatusTone } from '@/lib/leadStatus'
import { colors, shadows } from '@/theme/colors'

type IconName = keyof typeof Ionicons.glyphMap

export function LeadCard({
  lead,
  onPress,
  showMessage = true,
}: {
  lead: LeadSummary
  onPress: () => void
  showMessage?: boolean
}) {
  const phone = lead.phone.replace(/[^\d+]/g, '')
  const followUpOverdue = lead.nextFollowUpAt
    ? new Date(lead.nextFollowUpAt).getTime() < Date.now()
    : false
  const hasValue = lead.estimatedValueCentavos !== null && lead.estimatedValueCentavos !== undefined

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <View style={styles.topRow}>
          <View style={styles.titleWrap}>
            <Text style={styles.name} numberOfLines={1}>
              {lead.fullName}
            </Text>
            <Text style={styles.service} numberOfLines={1}>
              {lead.serviceLabel} · {lead.location}
            </Text>
          </View>
          <Badge
            tone={leadStatusTone(lead.status)}
            label={leadStatusLabel(lead.status, lead.statusLabel)}
          />
        </View>

        <View style={styles.valueRow}>
          {hasValue ? (
            <Text style={styles.value}>{formatPesos(lead.estimatedValueCentavos)}</Text>
          ) : (
            <Text style={styles.valueEmpty}>No estimate yet</Text>
          )}
          <View style={styles.timeWrap}>
            {followUpOverdue ? (
              <Ionicons name="alert-circle" size={12} color={colors.danger} />
            ) : null}
            <Text
              style={[styles.meta, followUpOverdue && styles.metaOverdue]}
              numberOfLines={1}
            >
              {followUpOverdue
                ? `Needs follow-up · ${relativeTime(lead.createdAt)}`
                : `${relativeTime(lead.createdAt)} · ${lead.sourceLabel}`}
            </Text>
          </View>
        </View>
      </Pressable>

      <View style={styles.actionRow}>
        <ActionButton
          icon="call-outline"
          label="Call"
          disabled={!phone}
          onPress={() => {
            if (phone) void Linking.openURL(`tel:${phone}`)
          }}
        />
        {showMessage ? (
          <ActionButton
            icon="chatbubble-outline"
            label="Message"
            disabled={!phone}
            onPress={() => {
              if (phone) void Linking.openURL(`sms:${phone}`)
            }}
          />
        ) : null}
        <ActionButton icon="open-outline" label="View" onPress={onPress} />
      </View>
    </View>
  )
}

function ActionButton({
  icon,
  label,
  onPress,
  disabled = false,
}: {
  icon: IconName
  label: string
  onPress: () => void
  disabled?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.action,
        pressed && !disabled && styles.pressed,
        disabled && styles.actionDisabled,
      ]}
    >
      <Ionicons name={icon} size={14} color={disabled ? colors.steel : colors.blue} />
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: 12,
    overflow: 'hidden',
    ...shadows.card,
  },
  main: { paddingHorizontal: 14, paddingTop: 13, paddingBottom: 11 },
  pressed: { opacity: 0.82 },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  titleWrap: { flex: 1 },
  name: { fontSize: 15, fontWeight: '800', color: colors.ink, letterSpacing: -0.1 },
  service: { marginTop: 3, fontSize: 12, color: colors.steel },
  valueRow: {
    marginTop: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  value: { fontSize: 18, fontWeight: '900', color: colors.ink, letterSpacing: -0.4 },
  valueEmpty: { fontSize: 12, fontWeight: '700', color: colors.steel },
  timeWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  meta: { flexShrink: 1, fontSize: 10.5, fontWeight: '600', color: 'rgba(82,99,116,0.86)' },
  metaOverdue: { color: colors.danger },
  actionRow: {
    flexDirection: 'row',
    gap: 7,
    borderTopWidth: 1,
    borderTopColor: 'rgba(10,31,52,0.07)',
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  action: {
    flex: 1,
    minHeight: 34,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#f8fafc',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
  },
  actionDisabled: { opacity: 0.45 },
  actionText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
    color: colors.ink,
  },
})
