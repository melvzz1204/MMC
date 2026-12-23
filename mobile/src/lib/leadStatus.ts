import type { BadgeTone } from '@/components/ui'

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
