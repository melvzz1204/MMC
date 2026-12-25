import { useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import * as ImagePicker from 'expo-image-picker'
import { VideoView, useVideoPlayer } from 'expo-video'
import * as WebBrowser from 'expo-web-browser'
import * as Sharing from 'expo-sharing'
import * as FileSystem from 'expo-file-system/legacy'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '@/api/client'
import type {
  AdConnection,
  AdMedia,
  AdPlatform,
  AdPost,
  AdPostTarget,
  AdsConnectionsResponse,
} from '@/api/types'
import { useAuth } from '@/auth/AuthContext'
import { ScreenHeader } from '@/components/ScreenHeader'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  type BadgeTone,
} from '@/components/ui'
import { relativeTime } from '@/lib/format'
import { colors } from '@/theme/colors'

type IconName = keyof typeof Ionicons.glyphMap

const PLATFORM_ICONS: Record<AdPlatform, IconName> = {
  facebook: 'logo-facebook',
  instagram: 'logo-instagram',
  linkedin: 'logo-linkedin',
  tiktok: 'logo-tiktok',
}

const TARGET_BADGE_TONES: Record<AdPostTarget['status'], BadgeTone> = {
  pending: 'neutral',
  publishing: 'blue',
  published: 'green',
  failed: 'red',
}

const POST_BADGE_TONES: Record<AdPost['status'], BadgeTone> = {
  publishing: 'blue',
  published: 'green',
  partial: 'gold',
  failed: 'red',
}

const POST_STATUS_LABELS: Record<AdPost['status'], string> = {
  publishing: 'Publishing',
  published: 'Published',
  partial: 'Needs attention',
  failed: 'Failed',
}

interface PickedMedia {
  uri: string
  kind: 'image' | 'video'
  fileName?: string | null
  mimeType?: string
  width?: number
  height?: number
  duration?: number | null
}

export default function AdsScreen() {
  const { can } = useAuth()
  const allowed = can('ads.manage')
  const queryClient = useQueryClient()
  const [selectedMedia, setSelectedMedia] = useState<AdMedia | null>(null)
  const [caption, setCaption] = useState('')
  const [selectedTargets, setSelectedTargets] = useState<Record<string, boolean>>({})
  const [uploading, setUploading] = useState(false)
  const [connecting, setConnecting] = useState<string | null>(null)
  const [publishing, setPublishing] = useState(false)
  const [retryingId, setRetryingId] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [composerError, setComposerError] = useState('')
  const [accountMessage, setAccountMessage] = useState('')

  const connectionsQuery = useQuery({
    queryKey: ['ads-connections'],
    queryFn: () => apiFetch<AdsConnectionsResponse>('/ads/connections'),
    enabled: allowed,
  })
  const mediaQuery = useQuery({
    queryKey: ['ads-media'],
    queryFn: () => apiFetch<{ items: AdMedia[] }>('/ads/media'),
    enabled: allowed,
  })
  const postsQuery = useQuery({
    queryKey: ['ads-posts'],
    queryFn: () => apiFetch<{ items: AdPost[] }>('/ads/posts'),
    enabled: allowed,
    refetchInterval: (query) =>
      query.state.data?.items?.some((post) => post.status === 'publishing') ? 4000 : false,
  })

  if (!allowed) {
    return (
      <Screen>
        <ScreenHeader title="Ads" showBell={false} />
        <View style={styles.padded}>
          <EmptyState
            title="Ads unavailable"
            description="Only admins and managers can create social posts."
          />
        </View>
      </Screen>
    )
  }

  const platforms = connectionsQuery.data?.platforms ?? []
  const posts = postsQuery.data?.items ?? []
  const mediaLibrary = mediaQuery.data?.items ?? []
  const connectedAccounts = platforms.flatMap((platform) =>
    platform.connections.filter((connection) => connection.status === 'connected'),
  )
  const publishableAccounts = connectedAccounts.filter((connection) => {
    const info = platforms.find((item) => item.platform === connection.platform)
    if (!info?.directPublishEnabled) return false
    if (connection.platform === 'tiktok' && selectedMedia?.kind === 'image') return false
    return true
  })
  const chosenTargets = publishableAccounts.filter((connection) => selectedTargets[connection.id])
  const hasPublishing = posts.some((post) => post.status === 'publishing')

  async function refreshAll() {
    await Promise.all([
      connectionsQuery.refetch(),
      mediaQuery.refetch(),
      postsQuery.refetch(),
    ])
  }

  async function onRefresh() {
    setRefreshing(true)
    try {
      await refreshAll()
    } finally {
      setRefreshing(false)
    }
  }

  async function handleConnect(platform: AdPlatform) {
    if (connecting) return
    setConnecting(platform)
    setAccountMessage('')
    try {
      const { authUrl } = await apiFetch<{ authUrl: string }>(
        `/ads/connections/${platform}/start`,
        { method: 'POST', body: {} },
      )
      const result = await WebBrowser.openAuthSessionAsync(authUrl, 'mmcops://ads/connected')
      if (result.type === 'success') {
        let status = ''
        let message = ''
        try {
          const parsed = new URL(result.url)
          status = parsed.searchParams.get('status') ?? ''
          message = parsed.searchParams.get('message') ?? ''
        } catch {
          status = 'error'
        }
        if (status === 'error') {
          setAccountMessage(message || 'Could not connect the account. Please try again.')
        } else {
          setAccountMessage('Account connected.')
          await refreshAll()
        }
      }
    } catch (caught) {
      setAccountMessage(caught instanceof Error ? caught.message : 'Could not connect the account.')
    } finally {
      setConnecting(null)
    }
  }

  async function handleDisconnect(connection: AdConnection) {
    setAccountMessage('')
    try {
      await apiFetch(`/ads/connections/${connection.id}`, { method: 'DELETE' })
      setSelectedTargets((current) => {
        const next = { ...current }
        delete next[connection.id]
        return next
      })
      await connectionsQuery.refetch()
    } catch (caught) {
      setAccountMessage(caught instanceof Error ? caught.message : 'Could not disconnect the account.')
    }
  }

  async function pickMedia(kind: 'image' | 'video') {
    if (uploading) return
    setComposerError('')
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (!permission.granted) {
        setComposerError('Allow photo access in your phone settings to choose media.')
        return
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: kind === 'image' ? ['images'] : ['videos'],
        allowsEditing: false,
        quality: 0.9,
        videoMaxDuration: 60,
      })
      if (result.canceled || !result.assets?.[0]) return
      const asset = result.assets[0]
      const picked: PickedMedia = {
        uri: asset.uri,
        kind,
        fileName: asset.fileName,
        mimeType: asset.mimeType ?? (kind === 'video' ? 'video/mp4' : 'image/jpeg'),
        width: asset.width,
        height: asset.height,
        duration: asset.duration,
      }
      await uploadPickedMedia(picked)
    } catch (caught) {
      setComposerError(caught instanceof Error ? caught.message : 'Could not open your photos.')
    }
  }

  async function uploadPickedMedia(asset: PickedMedia) {
    setUploading(true)
    setComposerError('')
    try {
      const form = new FormData()
      const name =
        asset.fileName || (asset.kind === 'video' ? 'ad-video.mp4' : 'ad-photo.jpg')
      form.append('file', {
        uri: asset.uri,
        name,
        type: asset.mimeType || (asset.kind === 'video' ? 'video/mp4' : 'image/jpeg'),
      } as any)
      if (asset.kind === 'video') {
        if (asset.width) form.append('width', String(asset.width))
        if (asset.height) form.append('height', String(asset.height))
        if (asset.duration) form.append('durationSeconds', String(asset.duration / 1000))
      }
      const media = await apiFetch<AdMedia>('/ads/media', { method: 'POST', body: form })
      setSelectedMedia(media)
      await mediaQuery.refetch()
    } catch (caught) {
      setComposerError(caught instanceof Error ? caught.message : 'Could not upload the media.')
    } finally {
      setUploading(false)
    }
  }

  async function handleDeleteMedia(media: AdMedia) {
    setComposerError('')
    try {
      await apiFetch(`/ads/media/${media.id}`, { method: 'DELETE' })
      if (selectedMedia?.id === media.id) setSelectedMedia(null)
      await mediaQuery.refetch()
    } catch (caught) {
      setComposerError(caught instanceof Error ? caught.message : 'Could not delete the media.')
    }
  }

  async function publishPost() {
    if (!selectedMedia || chosenTargets.length === 0 || publishing) return
    setPublishing(true)
    setComposerError('')
    try {
      await apiFetch('/ads/posts', {
        method: 'POST',
        body: {
          mediaId: selectedMedia.id,
          caption: caption.trim(),
          targets: chosenTargets.map((connection) => ({
            platform: connection.platform,
            connectionId: connection.id,
          })),
        },
      })
      setCaption('')
      setSelectedTargets({})
      await postsQuery.refetch()
    } catch (caught) {
      setComposerError(caught instanceof Error ? caught.message : 'Could not publish the post.')
    } finally {
      setPublishing(false)
    }
  }

  function handlePublishPress() {
    if (!selectedMedia) {
      setComposerError('Choose a photo or video first.')
      return
    }
    if (chosenTargets.length === 0) {
      setComposerError('Choose at least one social account.')
      return
    }
    setComposerError('')
    const list = chosenTargets
      .map((connection) => `${connection.platformLabel} (${connection.accountName})`)
      .join(', ')
    Alert.alert('Publish this post?', `Post to ${list}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Publish', onPress: () => void publishPost() },
    ])
  }

  async function handleRetry(post: AdPost) {
    if (retryingId) return
    setRetryingId(post.id)
    try {
      await apiFetch(`/ads/posts/${post.id}/retry`, { method: 'POST', body: {} })
      await postsQuery.refetch()
    } catch (caught) {
      setComposerError(caught instanceof Error ? caught.message : 'Could not retry the post.')
    } finally {
      setRetryingId(null)
    }
  }

  async function sharePost(post: AdPost) {
    const message = post.caption || 'Check out MMC Construction Services.'
    try {
      if (Platform.OS !== 'web' && post.media?.previewUrl) {
        const extension = post.media.kind === 'video' ? 'mp4' : 'jpg'
        const target = `${FileSystem.cacheDirectory}ad-${post.id}.${extension}`
        const downloaded = await FileSystem.downloadAsync(post.media.previewUrl, target)
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(downloaded.uri, {
            mimeType: post.media.mimeType,
            dialogTitle: 'Share ad',
          })
          return
        }
      }
      await Share.share({ message })
    } catch {
      setComposerError('Could not open the share sheet.')
    }
  }

  function toggleTarget(connectionId: string) {
    setSelectedTargets((current) => ({ ...current, [connectionId]: !current[connectionId] }))
  }

  const loading = connectionsQuery.isLoading && mediaQuery.isLoading && postsQuery.isLoading
  const error = connectionsQuery.error || mediaQuery.error || postsQuery.error

  return (
    <Screen>
      <ScreenHeader title="Ads" subtitle="Upload and post to social media" />
      {loading ? (
        <View style={styles.padded}>
          <LoadingState label="Loading ads..." />
        </View>
      ) : error && !connectionsQuery.data ? (
        <View style={styles.padded}>
          <ErrorState
            message={error instanceof Error ? error.message : 'Could not load ads.'}
            onRetry={() => void refreshAll()}
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
        >
          <Card style={styles.card}>
            <Text style={styles.eyebrow}>Social accounts</Text>
            {accountMessage ? <Text style={styles.infoText}>{accountMessage}</Text> : null}
            {connectionsQuery.isError ? (
              <Text style={styles.errorText}>Could not load connected accounts.</Text>
            ) : null}
            {platforms.map((platform) => {
              const live = platform.connections.filter((item) => item.status === 'connected')
              const expired = platform.connections.some((item) => item.status !== 'connected')
              const badgeLabel = !platform.configured
                ? 'Not set up'
                : live.length > 0
                  ? 'Connected'
                  : expired
                    ? 'Reconnect'
                    : 'Not connected'
              const badgeTone: BadgeTone = !platform.configured
                ? 'neutral'
                : live.length > 0
                  ? 'green'
                  : expired
                    ? 'red'
                    : 'neutral'
              return (
                <View key={platform.platform} style={styles.platformBlock}>
                  <View style={styles.platformHead}>
                    <View style={styles.platformTitleRow}>
                      <Ionicons
                        name={PLATFORM_ICONS[platform.platform]}
                        size={18}
                        color={colors.ink}
                      />
                      <Text style={styles.platformName}>{platform.label}</Text>
                    </View>
                    <Badge label={badgeLabel} tone={badgeTone} />
                  </View>
                  {platform.connections.map((connection) => (
                    <View key={connection.id} style={styles.accountRow}>
                      <View style={styles.accountInfo}>
                        <Text style={styles.accountName} numberOfLines={1}>
                          {connection.accountName}
                        </Text>
                        <Text style={styles.accountMeta}>
                          {connection.status === 'connected'
                            ? platform.directPublishEnabled
                              ? 'Ready to post'
                              : 'Connected · direct posting not approved yet'
                            : 'Reconnect needed'}
                        </Text>
                      </View>
                      <Button
                        label="Disconnect"
                        variant="ghost"
                        compact
                        onPress={() => void handleDisconnect(connection)}
                      />
                    </View>
                  ))}
                  {!platform.configured ? (
                    <Text style={styles.hint}>Not set up on the server yet.</Text>
                  ) : platform.connections.length === 0 || expired ? (
                    <Button
                      label={
                        connecting === platform.platform
                          ? 'Opening...'
                          : live.length > 0
                            ? 'Reconnect'
                            : 'Connect'
                      }
                      variant="outline"
                      compact
                      loading={connecting === platform.platform}
                      disabled={connecting !== null}
                      onPress={() => void handleConnect(platform.platform)}
                    />
                  ) : null}
                  {platform.platform === 'tiktok' && platform.configured && !platform.directPublishEnabled ? (
                    <Text style={styles.hint}>
                      TikTok direct posting is not approved yet. Use Share from phone.
                    </Text>
                  ) : null}
                </View>
              )
            })}
          </Card>

          <Card style={styles.card}>
            <Text style={styles.eyebrow}>New post</Text>
            {selectedMedia ? (
              <View style={styles.selectedWrap}>
                <MediaPreview media={selectedMedia} />
                <View style={styles.selectedRow}>
                  <Text style={styles.selectedName} numberOfLines={1}>
                    {selectedMedia.originalName}
                  </Text>
                  <Button
                    label="Remove"
                    variant="ghost"
                    compact
                    onPress={() => setSelectedMedia(null)}
                  />
                </View>
              </View>
            ) : (
              <Text style={styles.hint}>Choose a photo or a short video (MP4, up to 60 seconds).</Text>
            )}
            <View style={styles.pickRow}>
              <Button
                label="Choose Photo"
                variant="outline"
                compact
                loading={uploading}
                disabled={uploading}
                onPress={() => void pickMedia('image')}
                style={{ flex: 1 }}
              />
              <Button
                label="Choose Video"
                variant="outline"
                compact
                loading={uploading}
                disabled={uploading}
                onPress={() => void pickMedia('video')}
                style={{ flex: 1 }}
              />
            </View>

            <Text style={styles.fieldLabel}>Caption</Text>
            <TextInput
              value={caption}
              onChangeText={setCaption}
              placeholder="Write a short caption..."
              placeholderTextColor="rgba(82,99,116,0.6)"
              multiline
              maxLength={2200}
              style={styles.captionInput}
            />
            <Text style={styles.charCount}>{caption.length} / 2200</Text>

            <Text style={styles.fieldLabel}>Post to</Text>
            {publishableAccounts.length === 0 ? (
              <Text style={styles.hint}>
                Connect a social account above to choose where to post.
              </Text>
            ) : (
              publishableAccounts.map((connection) => {
                const checked = Boolean(selectedTargets[connection.id])
                return (
                  <Pressable
                    key={connection.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    onPress={() => toggleTarget(connection.id)}
                    style={styles.targetRow}
                  >
                    <Ionicons
                      name={checked ? 'checkbox' : 'square-outline'}
                      size={21}
                      color={checked ? colors.blue : colors.steel}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.targetAccount} numberOfLines={1}>
                        {connection.accountName}
                      </Text>
                      <Text style={styles.targetPlatform}>{connection.platformLabel}</Text>
                    </View>
                  </Pressable>
                )
              })
            )}
            {selectedMedia?.kind === 'image' &&
            connectedAccounts.some((connection) => connection.platform === 'tiktok') ? (
              <Text style={styles.hint}>TikTok needs a video. Choose a video to post there.</Text>
            ) : null}

            {composerError ? <Text style={styles.errorText}>{composerError}</Text> : null}
            <Button
              label={publishing ? 'Publishing...' : 'Publish'}
              loading={publishing}
              disabled={uploading}
              onPress={handlePublishPress}
              style={{ marginTop: 12 }}
            />
          </Card>

          {mediaLibrary.length > 0 ? (
            <Card style={styles.card}>
              <Text style={styles.eyebrow}>Uploaded media</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mediaRow}>
                {mediaLibrary.map((media) => (
                  <View key={media.id} style={styles.mediaItem}>
                    <Pressable onPress={() => setSelectedMedia(media)} style={styles.mediaThumbWrap}>
                      {media.kind === 'image' ? (
                        <Image source={{ uri: media.previewUrl }} style={styles.mediaThumb} />
                      ) : (
                        <View style={styles.videoThumb}>
                          <Ionicons name="videocam-outline" size={24} color={colors.blue} />
                          <Text style={styles.videoThumbText}>
                            {media.durationSeconds ? `${media.durationSeconds}s` : 'Video'}
                          </Text>
                        </View>
                      )}
                      {selectedMedia?.id === media.id ? (
                        <View style={styles.selectedBadge}>
                          <Ionicons name="checkmark" size={12} color={colors.white} />
                        </View>
                      ) : null}
                    </Pressable>
                    <Pressable onPress={() => void handleDeleteMedia(media)} style={styles.deleteMedia}>
                      <Ionicons name="trash-outline" size={13} color={colors.danger} />
                    </Pressable>
                  </View>
                ))}
              </ScrollView>
            </Card>
          ) : null}

          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Recent posts</Text>
            {hasPublishing ? <Text style={styles.autoRefresh}>Updating...</Text> : null}
          </View>
          {posts.length === 0 ? (
            <EmptyState
              title="No posts yet"
              description="Your published social posts will show up here."
            />
          ) : (
            posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                retrying={retryingId === post.id}
                onRetry={() => void handleRetry(post)}
                onShare={() => void sharePost(post)}
              />
            ))
          )}
        </ScrollView>
      )}
    </Screen>
  )
}

function MediaPreview({ media }: { media: AdMedia }) {
  if (media.kind === 'video') {
    return <VideoPreview uri={media.previewUrl} />
  }
  return <Image source={{ uri: media.previewUrl }} style={styles.previewImage} resizeMode="cover" />
}

function VideoPreview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = true
    instance.muted = true
  })
  return (
    <VideoView
      player={player}
      style={styles.previewVideo}
      contentFit="contain"
      nativeControls
    />
  )
}

function PostCard({
  post,
  retrying,
  onRetry,
  onShare,
}: {
  post: AdPost
  retrying: boolean
  onRetry: () => void
  onShare: () => void
}) {
  const hasFailed = post.targets.some((target) => target.status === 'failed')
  return (
    <Card style={styles.postCard}>
      <View style={styles.postHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.postCaption} numberOfLines={2}>
            {post.caption || 'No caption'}
          </Text>
          <Text style={styles.postTime}>{relativeTime(post.createdAt)}</Text>
        </View>
        <Badge label={POST_STATUS_LABELS[post.status]} tone={POST_BADGE_TONES[post.status]} />
      </View>
      {post.media?.previewUrl ? (
        <>
          <Text style={styles.targetSummary}>
            {post.media.kind === 'video' ? 'Video' : 'Photo'} · {post.media.originalName}
          </Text>
        </>
      ) : null}
      <View style={styles.targetList}>
        {post.targets.map((target) => (
          <View key={target.id} style={styles.postTargetRow}>
            <Ionicons name={PLATFORM_ICONS[target.platform]} size={15} color={colors.ink} />
            <View style={{ flex: 1 }}>
              <Text style={styles.postTargetName} numberOfLines={1}>
                {target.accountName || target.platformLabel}
              </Text>
              {target.errorMessage ? (
                <Text style={styles.postTargetError}>{target.errorMessage}</Text>
              ) : null}
            </View>
            <Badge
              label={target.status === 'publishing' ? 'Posting' : target.status === 'published' ? 'Published' : target.status === 'failed' ? 'Failed' : 'Waiting'}
              tone={TARGET_BADGE_TONES[target.status]}
            />
          </View>
        ))}
      </View>
      <View style={styles.postActions}>
        {hasFailed ? (
          <Button
            label={retrying ? 'Retrying...' : 'Retry failed'}
            variant="outline"
            compact
            loading={retrying}
            onPress={onRetry}
            style={{ flex: 1 }}
          />
        ) : null}
        <Button label="Share from phone" variant="ghost" compact onPress={onShare} style={{ flex: 1 }} />
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  padded: { paddingHorizontal: 16 },
  content: { paddingHorizontal: 16, paddingBottom: 32 },
  card: { padding: 16, marginBottom: 12 },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.steel,
    marginBottom: 8,
  },
  hint: { marginTop: 8, fontSize: 12, lineHeight: 18, color: colors.steel },
  infoText: { marginBottom: 8, fontSize: 12, fontWeight: '600', color: colors.blueDeep },
  errorText: { marginTop: 8, fontSize: 12, lineHeight: 18, color: colors.danger, fontWeight: '600' },
  platformBlock: {
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(10,31,52,0.07)',
    gap: 8,
  },
  platformHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  platformTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  platformName: { fontSize: 13, fontWeight: '800', color: colors.ink },
  accountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  accountInfo: { flex: 1 },
  accountName: { fontSize: 12.5, fontWeight: '700', color: colors.ink },
  accountMeta: { marginTop: 2, fontSize: 11, color: colors.steel },
  selectedWrap: { marginBottom: 10 },
  selectedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  selectedName: { flex: 1, fontSize: 12, fontWeight: '600', color: colors.steel },
  previewImage: { width: '100%', height: 190, borderRadius: 12, backgroundColor: colors.mist },
  previewVideo: { width: '100%', height: 190, borderRadius: 12, backgroundColor: colors.ink },
  pickRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  fieldLabel: {
    marginTop: 14,
    marginBottom: 6,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.steel,
  },
  captionInput: {
    minHeight: 86,
    borderWidth: 1,
    borderColor: '#d5dfe9',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.ink,
    textAlignVertical: 'top',
    backgroundColor: '#f9fbfd',
  },
  charCount: { marginTop: 4, fontSize: 10, color: colors.steel, textAlign: 'right' },
  targetRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 7 },
  targetAccount: { fontSize: 13, fontWeight: '700', color: colors.ink },
  targetPlatform: { marginTop: 1, fontSize: 11, color: colors.steel },
  mediaRow: { gap: 10, paddingTop: 4, paddingBottom: 2 },
  mediaItem: { width: 96 },
  mediaThumbWrap: { width: 96, height: 96, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.mist },
  mediaThumb: { width: '100%', height: '100%' },
  videoThumb: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: colors.blueSoft },
  videoThumbText: { fontSize: 10, fontWeight: '700', color: colors.blueDeep },
  selectedBadge: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteMedia: { marginTop: 5, alignItems: 'center', paddingVertical: 3 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.steel,
  },
  autoRefresh: { fontSize: 10.5, fontWeight: '700', color: colors.blue },
  postCard: { padding: 14, marginBottom: 12 },
  postHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  postCaption: { fontSize: 13.5, fontWeight: '700', color: colors.ink, lineHeight: 19 },
  postTime: { marginTop: 3, fontSize: 10.5, color: colors.steel },
  targetSummary: { marginTop: 8, fontSize: 11, color: colors.steel },
  targetList: { marginTop: 10, gap: 7 },
  postTargetRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  postTargetName: { fontSize: 12, fontWeight: '700', color: colors.ink },
  postTargetError: { marginTop: 2, fontSize: 10.5, lineHeight: 15, color: colors.danger },
  postActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
})
