const manilaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function manilaToday(): string {
  return manilaDate.format(new Date())
}

export function manilaDaysAgo(days: number): string {
  return manilaDate.format(new Date(Date.now() - days * 24 * 60 * 60 * 1000))
}

export function manilaMonthStart(): string {
  return `${manilaToday().slice(0, 8)}01`
}

export function reportQuery(from: string, to: string): string {
  const params = new URLSearchParams()
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  const query = params.toString()
  return query ? `?${query}` : ''
}
