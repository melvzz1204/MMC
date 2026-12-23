import type { BadgeTone } from '@/components/ui'

const SIMPLE_STATUS_LABELS: Record<string, string> = {
  new: 'New',
  contacted: 'Contacted',
  qualified: 'Interested',
  site_visit: 'Site Visit',
  proposal_sent: 'Quote Sent',
  won: 'Won',
  lost: 'Lost',
  archived: 'Archived',
}

export function leadStatusLabel(status: string, fallback = ''): string {
  return SIMPLE_STATUS_LABELS[status] ?? fallback
}

export function simplifyStatusText(text: string): string {
  return text.replaceAll('Proposal Sent', 'Quote Sent').replaceAll('Qualified', 'Interested')
}

export function leadStatusTone(status: string): BadgeTone {
  switch (status) {
    case 'new':
      return 'blue'
    case 'contacted':
      return 'gold'
    case 'qualified':
    case 'site_visit':
    case 'proposal_sent':
      return 'navy'
    case 'won':
      return 'green'
    case 'lost':
      return 'red'
    case 'archived':
      return 'neutral'
    default:
      return 'neutral'
  }
}
