import {
  Building2,
  Calculator,
  DraftingCompass,
  Hammer,
  HardHat,
  Ruler,
} from 'lucide-react'

export const services = [
  {
    id: 'design-build',
    number: '01',
    title: 'Design & Build',
    description:
      'Integrated design and construction from concept to completion, with one accountable team from first plan to final turnover.',
    Icon: DraftingCompass,
  },
  {
    id: 'renovation',
    number: '02',
    title: 'House & Building Renovation',
    description:
      'Practical, well-executed upgrades that improve how existing homes and buildings look, function, and perform.',
    Icon: Hammer,
  },
  {
    id: 'fit-out',
    number: '03',
    title: 'General Fit-Out Works',
    description:
      'Interior and facade fit-out for retail, commercial, and residential spaces, delivered with tight coordination and clean finishes.',
    Icon: Building2,
  },
  {
    id: 'engineering-inspection',
    number: '04',
    title: 'Engineering Services & Site Inspection',
    description:
      'Practical engineering support and thorough site checks that keep work accurate, compliant, and on track.',
    Icon: Ruler,
  },
  {
    id: 'supervision-management',
    number: '05',
    title: 'Project Supervision & Management',
    description:
      'Hands-on coordination of teams, schedules, and resources so every phase moves forward smoothly.',
    Icon: HardHat,
  },
  {
    id: 'quantity-survey',
    number: '06',
    title: 'Quantity Survey & Cost Estimates',
    description:
      'Clear quantity take-offs and dependable cost estimates that support confident planning from day one.',
    Icon: Calculator,
  },
]

export const serviceOptions = [
  ...services.map((service) => ({ value: service.id, label: service.title })),
  { value: 'not-sure', label: 'Not sure yet' },
]
