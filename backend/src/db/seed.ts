import { DEFAULT_LOSS_REASONS, SERVICE_CATALOG } from '@mmc/shared'
import { LossReason, Service, Settings } from './models'

export const DEFAULT_SETTINGS = {
  company: {
    name: 'M.M. Carpio Construction Services',
    email: 'mmcarpioconstruct@gmail.com',
    phone: '(02) 8995-8023 / 0921 780 1834',
    address:
      'Block 6, Lot 6, Phase 3A, Eastwood Greenview, San Isidro, 1860 Rodriguez (Montalban), Rizal',
  },
  targets: {
    firstResponseMinutes: 240,
    staleLeadDays: 7,
    projectUpdateStaleDays: 7,
  },
}

export async function ensureDefaults() {
  await Service.bulkWrite(
    SERVICE_CATALOG.map((service) => ({
      updateOne: {
        filter: { _id: service.id },
        update: {
          $set: { title: service.title, sortOrder: service.sortOrder, isActive: true },
          $setOnInsert: { _id: service.id },
        },
        upsert: true,
      },
    })),
  )

  const reasonCount = await LossReason.estimatedDocumentCount()
  if (reasonCount === 0) {
    await LossReason.insertMany(
      DEFAULT_LOSS_REASONS.map((label, index) => ({
        label,
        sortOrder: index + 1,
        isActive: true,
      })),
    )
  }

  await Settings.findByIdAndUpdate(
    'company',
    { $setOnInsert: DEFAULT_SETTINGS },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  )
}
