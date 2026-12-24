import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import Constants from 'expo-constants'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '@/auth/AuthContext'
import { ApiError } from '@/api/client'
import { colors, shadows } from '@/theme/colors'

type FocusedField = 'email' | 'password' | null

export default function LoginScreen() {
  const { login } = useAuth()
  const insets = useSafeAreaInsets()
  const scrollRef = useRef<any>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [focused, setFocused] = useState<FocusedField>(null)
  const [keyboardVisible, setKeyboardVisible] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true))
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false))
    return () => {
      showSub.remove()
      hideSub.remove()
    }
  }, [])

  function handlePasswordFocus() {
    setFocused('password')
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 180)
  }

  async function handleSubmit() {
    if (submitting) return
    setError('')
    if (!email.trim() || !password) {
      setError('Enter your email and password.')
      return
    }
    setSubmitting(true)
    try {
      await login(email.trim(), password)
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : caught instanceof Error && caught.message
            ? caught.message
            : 'Could not sign in. Try again.',
      )
      setSubmitting(false)
    }
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      {!keyboardVisible ? (
        <View style={styles.hero}>
          <View style={styles.orbOne} />
          <View style={styles.orbTwo} />
          <SafeAreaView edges={['top']} style={styles.heroSafe}>
            <View style={styles.brandWrap}>
              <Text style={styles.brandTitle}>
                MMC <Text style={styles.brandTitleGold}>OPS</Text>
              </Text>
              <Text style={styles.brandSub}>Construction Management App</Text>
            </View>
          </SafeAreaView>
        </View>
      ) : null}

      <KeyboardAvoidingView
        style={styles.formWrap}
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.formContent,
            keyboardVisible && { paddingTop: insets.top + 12 },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Welcome Back</Text>
            <Text style={styles.cardSubtitle}>
              Sign in to manage your quotes and projects
            </Text>

            {error ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle-outline" size={16} color={colors.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <View style={styles.field}>
              <Text style={styles.label}>Email address</Text>
              <View style={[styles.inputWrap, focused === 'email' && styles.inputWrapFocused]}>
                <Ionicons name="mail-outline" size={17} color={colors.steel} />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  onFocus={() => setFocused('email')}
                  onBlur={() => setFocused(null)}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  placeholder="you@example.com"
                  placeholderTextColor="rgba(82,99,116,0.62)"
                  style={styles.input}
                  editable={!submitting}
                />
              </View>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Password</Text>
              <View style={[styles.inputWrap, focused === 'password' && styles.inputWrapFocused]}>
                <Ionicons name="lock-closed-outline" size={17} color={colors.steel} />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  onFocus={handlePasswordFocus}
                  onBlur={() => setFocused(null)}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType="password"
                  placeholder="Enter your password"
                  placeholderTextColor="rgba(82,99,116,0.62)"
                  style={styles.input}
                  editable={!submitting}
                  onSubmitEditing={() => void handleSubmit()}
                  returnKeyType="go"
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  hitSlop={8}
                  onPress={() => setShowPassword((value) => !value)}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={colors.steel}
                  />
                </Pressable>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sign in"
              onPress={() => void handleSubmit()}
              disabled={submitting}
              style={({ pressed }) => [
                styles.submit,
                pressed && !submitting && { opacity: 0.85 },
                submitting && { opacity: 0.65 },
              ]}
            >
              {submitting ? (
                <ActivityIndicator color={colors.ink} />
              ) : (
                <>
                  <Text style={styles.submitText}>Sign in</Text>
                  <Ionicons name="arrow-forward" size={16} color={colors.ink} />
                </>
              )}
            </Pressable>

            <View style={styles.secureRow}>
              <Ionicons name="shield-checkmark-outline" size={14} color={colors.steel} />
              <Text style={styles.secureText}>
                For MMC staff only · You will stay signed in on this phone
              </Text>
            </View>
          </View>

          <Text style={styles.helper}>Need help? Contact the MMC office.</Text>
          <Text style={styles.version}>
            MMC Ops · v{Constants.expoConfig?.version ?? '1.0.0'}
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ink },
  hero: { backgroundColor: colors.ink, paddingBottom: 30, overflow: 'hidden' },
  orbOne: {
    position: 'absolute',
    width: 230,
    height: 230,
    borderRadius: 115,
    backgroundColor: 'rgba(20,104,196,0.18)',
    top: -90,
    right: -80,
  },
  orbTwo: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(244,183,64,0.10)',
    bottom: -70,
    left: -50,
  },
  heroSafe: { paddingHorizontal: 22, paddingTop: 42 },
  brandWrap: { alignItems: 'center' },
  brandTitle: {
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.white,
  },
  brandTitleGold: { color: colors.gold },
  brandSub: {
    marginTop: 4,
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: 'rgba(231,236,241,0.78)',
  },
  formWrap: { flex: 1 },
  formContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 16, paddingBottom: 30 },
  card: {
    backgroundColor: colors.white,
    borderRadius: 24,
    padding: 22,
    ...shadows.lift,
  },
  cardTitle: {
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: -0.5,
    color: colors.ink,
  },
  cardSubtitle: {
    marginTop: 5,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.steel,
  },
  errorBox: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    backgroundColor: colors.dangerBg,
    padding: 11,
  },
  errorText: { flex: 1, color: colors.danger, fontSize: 12.5, lineHeight: 18, fontWeight: '600' },
  field: { marginTop: 16 },
  label: {
    marginBottom: 6,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: colors.steel,
  },
  inputWrap: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderColor: '#d5dfe9',
    borderRadius: 12,
    backgroundColor: '#f9fbfd',
    paddingHorizontal: 13,
  },
  inputWrapFocused: {
    borderColor: colors.blue,
    backgroundColor: colors.white,
  },
  input: {
    flex: 1,
    paddingVertical: 11,
    fontSize: 15,
    color: colors.ink,
  },
  submit: {
    marginTop: 20,
    minHeight: 50,
    borderRadius: 13,
    backgroundColor: colors.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitText: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    color: colors.ink,
  },
  secureRow: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(10,31,52,0.07)',
  },
  secureText: { flexShrink: 1, fontSize: 10.5, lineHeight: 15, color: colors.steel, fontWeight: '600' },
  helper: {
    marginTop: 16,
    fontSize: 11.5,
    color: 'rgba(231,236,241,0.78)',
    textAlign: 'center',
  },
  version: {
    marginTop: 8,
    fontSize: 10.5,
    color: 'rgba(231,236,241,0.5)',
    textAlign: 'center',
  },
})
