const LOCAL_DEV_ORIGIN_PATTERN =
  /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/i

export function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '')
}

export function isAllowedOrigin(
  origin: string,
  allowedOrigins: Iterable<string>,
  options: { allowLocalDev?: boolean } = {},
): boolean {
  if (!origin) return true
  const normalized = normalizeOrigin(origin)
  for (const allowed of allowedOrigins) {
    if (normalizeOrigin(allowed) === normalized) return true
  }
  return Boolean(options.allowLocalDev) && LOCAL_DEV_ORIGIN_PATTERN.test(normalized)
}
