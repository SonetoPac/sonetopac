import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { ensureAllIndexes, verifyAllIndexes } from '@/scripts/migrations/001-indexes';

let replSet: MongoMemoryReplSet | null = null;

export async function startTestMongo(): Promise<void> {
  if (mongoose.connection.readyState === 1) return;
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  const uri = replSet.getUri();
  await mongoose.connect(uri, { dbName: 'sonetopac_test', autoIndex: false });
  await ensureAllIndexes();
  await verifyAllIndexes();
}

export async function clearTestMongo(): Promise<void> {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

export async function stopTestMongo(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
}
