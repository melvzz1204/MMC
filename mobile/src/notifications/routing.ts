export function resolveNotificationRoute(link: string | null | undefined): string {
  if (!link) return '/(tabs)/notifications'
  const leadMatch = /^\/admin\/leads\/([0-9a-fA-F]{24})/.exec(link)
  if (leadMatch) return `/leads/${leadMatch[1]}`
  if (link.startsWith('/admin/leads')) return '/(tabs)/quotes'
  if (link.startsWith('/admin/notifications')) return '/(tabs)/notifications'
  if (link.startsWith('/admin/settings')) return '/(tabs)/account'
  return '/(tabs)/notifications'
}
