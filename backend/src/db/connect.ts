import mongoose from 'mongoose'
import './models'
import { Session, Job } from './models'

export interface DatabaseOptions {
  mongoUri: string
  mongoDbName: string
  autoIndex?: boolean
}

export async function connectDatabase({ mongoUri, mongoDbName, autoIndex = false }: DatabaseOptions) {
  mongoose.set('strictQuery', true)
  await mongoose.connect(mongoUri, {
    dbName: mongoDbName,
    autoIndex,
    serverSelectionTimeoutMS: 15000,
  })
  if (autoIndex) {
    await syncAllIndexes()
  }
}

export async function syncAllIndexes() {
  const models = Object.values(mongoose.models)
  for (const model of models) {
    await model.syncIndexes()
  }
  await Session.syncIndexes()
  await Job.syncIndexes()
}

export async function disconnectDatabase() {
  await mongoose.disconnect()
}
