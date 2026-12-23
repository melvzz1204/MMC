import type { ReactNode } from 'react'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { colors, shadows } from '@/theme/colors'

export type BadgeTone = 'neutral' | 'blue' | 'green' | 'gold' | 'red' | 'navy'

const badgeToneStyles: Record<BadgeTone, { bg: string; border: string; text: string }> = {
  neutral: { bg: colors.mist, border: colors.mist, text: colors.steel },
  blue: { bg: colors.blue, border: colors.blue, text: colors.white },
  green: { bg: colors.success, border: colors.success, text: colors.white },
  gold: { bg: colors.gold, border: colors.gold, text: colors.ink },
  red: { bg: colors.danger, border: colors.danger, text: colors.white },
  navy: { bg: colors.ink, border: colors.ink, text: colors.white },
}

export function Screen({
  children,
  style,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
}) {
  return (
    <SafeAreaView edges={['top']} style={[styles.screen, style]}>
      {children}
    </SafeAreaView>
  )
}

export function Card({
  children,
  style,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
}) {
  return <View style={[styles.card, style]}>{children}</View>
}

export function Badge({
  tone = 'neutral',
  label,
  style,
}: {
  tone?: BadgeTone
  label: string
  style?: StyleProp<ViewStyle>
}) {
  const palette = badgeToneStyles[tone]
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: palette.bg, borderColor: palette.border },
        style,
      ]}
    >
      <Text style={[styles.badgeText, { color: palette.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  )
}

type ButtonVariant = 'primary' | 'navy' | 'outline' | 'ghost' | 'danger'

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
  compact = false,
}: {
  label: string
  onPress: () => void
  variant?: ButtonVariant
  disabled?: boolean
  loading?: boolean
  style?: StyleProp<ViewStyle>
  compact?: boolean
}) {
  const isDisabled = disabled || loading
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        buttonVariants[variant],
        pressed && !isDisabled && styles.buttonPressed,
        isDisabled && styles.buttonDisabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' ? colors.ink : colors.white}
        />
      ) : (
        <Text style={[styles.buttonText, buttonTextVariants[variant]]}>{label}</Text>
      )}
    </Pressable>
  )
}

const buttonVariants: Record<ButtonVariant, ViewStyle> = {
  primary: { backgroundColor: colors.gold, borderColor: colors.gold },
  navy: { backgroundColor: colors.ink, borderColor: colors.ink },
  outline: { backgroundColor: colors.white, borderColor: colors.line },
  ghost: { backgroundColor: 'transparent', borderColor: 'transparent' },
  danger: { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder },
}

const buttonTextVariants: Record<ButtonVariant, { color: string }> = {
  primary: { color: colors.ink },
  navy: { color: colors.white },
  outline: { color: colors.ink },
  ghost: { color: colors.steel },
  danger: { color: colors.danger },
}

export function Field({
  label,
  error,
  hint,
  style,
  inputStyle,
  ...props
}: TextInputProps & {
  label: string
  error?: string
  hint?: string
  style?: StyleProp<ViewStyle>
  inputStyle?: TextInputProps['style']
}) {
  return (
    <View style={style}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor="rgba(78,93,107,0.6)"
        style={[styles.input, error ? styles.inputError : null, inputStyle]}
        {...props}
      />
      {hint && !error ? <Text style={styles.fieldHint}>{hint}</Text> : null}
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  )
}

export function ModalSheet({
  visible,
  title,
  subtitle,
  onClose,
  children,
}: {
  visible: boolean
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.modalRoot}>
        <Pressable style={styles.modalBackdrop} onPress={onClose} />
        <View style={styles.modalSheet}>
          <View style={styles.modalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalTitle}>{title}</Text>
              {subtitle ? <Text style={styles.modalSubtitle}>{subtitle}</Text> : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={onClose}
              style={styles.modalClose}
            >
              <Text style={styles.modalCloseText}>Close</Text>
            </Pressable>
          </View>
          {children}
        </View>
      </View>
    </Modal>
  )
}

export function StatBlock({
  label,
  value,
  tone = 'default',
}: {
  label: string
  value: string | number
  tone?: 'default' | 'blue' | 'red' | 'green'
}) {
  const color =
    tone === 'blue'
      ? colors.blue
      : tone === 'red'
        ? colors.danger
        : tone === 'green'
          ? colors.success
          : colors.ink
  return (
    <View style={styles.statBlock}>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  )
}

export function SectionTitle({
  title,
  action,
}: {
  title: string
  action?: { label: string; onPress: () => void }
}) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? (
        <Pressable onPress={action.onPress} accessibilityRole="button">
          <Text style={styles.sectionAction}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <View style={styles.stateBox}>
      <ActivityIndicator color={colors.blue} />
      <Text style={styles.stateText}>{label}</Text>
    </View>
  )
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <View style={styles.errorBox}>
      <Text style={styles.errorText}>{message}</Text>
      {onRetry ? (
        <Button label="Try again" variant="outline" compact onPress={onRetry} style={{ marginTop: 12 }} />
      ) : null}
    </View>
  )
}

export function EmptyState({
  title,
  description,
}: {
  title: string
  description?: string
}) {
  return (
    <View style={styles.emptyBox}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {description ? <Text style={styles.emptyDescription}>{description}</Text> : null}
    </View>
  )
}

export function ProgressRow({
  label,
  value,
  max,
  suffix,
}: {
  label: string
  value: number
  max: number
  suffix?: string
}) {
  const width = max > 0 ? Math.max(4, Math.round((value / max) * 100)) : 0
  return (
    <View style={styles.progressRow}>
      <View style={styles.progressHeader}>
        <Text style={styles.progressLabel} numberOfLines={1}>
          {label}
        </Text>
        <Text style={styles.progressValue}>
          {value}
          {suffix ?? ''}
        </Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${width}%` }]} />
      </View>
    </View>
  )
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    ...shadows.card,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  button: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  buttonCompact: { minHeight: 38, paddingHorizontal: 12, paddingVertical: 6 },
  buttonPressed: { opacity: 0.8 },
  buttonDisabled: { opacity: 0.5 },
  buttonText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.steel,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#d5dfe9',
    borderRadius: 12,
    backgroundColor: colors.white,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 15,
    color: colors.ink,
  },
  inputError: { borderColor: colors.danger },
  fieldHint: { marginTop: 5, fontSize: 12, color: colors.steel },
  fieldError: { marginTop: 5, fontSize: 12, color: colors.danger, fontWeight: '600' },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(9,26,42,0.62)',
  },
  modalSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 34,
    maxHeight: '92%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: colors.ink,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  modalSubtitle: { marginTop: 4, fontSize: 13, color: colors.steel, lineHeight: 19 },
  modalClose: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
  },
  modalCloseText: { fontSize: 11, fontWeight: '800', color: colors.steel, textTransform: 'uppercase' },
  statBlock: { flex: 1, minWidth: 80 },
  statValue: { fontSize: 24, fontWeight: '900', color: colors.ink, letterSpacing: -0.5 },
  statLabel: {
    marginTop: 2,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.steel,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.ink,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  sectionAction: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.blue,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  stateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 40,
  },
  stateText: { color: colors.steel, fontSize: 14 },
  errorBox: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    backgroundColor: colors.dangerBg,
    padding: 16,
  },
  errorText: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 34,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.line,
    backgroundColor: 'rgba(255,255,255,0.7)',
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: colors.ink,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  emptyDescription: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19,
    color: colors.steel,
    textAlign: 'center',
  },
  progressRow: { marginBottom: 12 },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginBottom: 5 },
  progressLabel: { flex: 1, fontSize: 13, color: colors.ink, fontWeight: '600' },
  progressValue: { fontSize: 12, color: colors.steel, fontWeight: '700' },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: colors.mist,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 999, backgroundColor: colors.blue },
})
