import 'dotenv/config';
import mongoose from 'mongoose';
import { sha256Hex } from '@/lib/security/crypto';

async function main() {
  const dbName = process.env.MONGODB_TEST_DATABASE ?? 'sonetopac_test';
  if (dbName.toLowerCase().includes('prod')) {
    console.error('Refusing to run backup-restore validation against production DB');
    process.exit(1);
  }
  const uri = process.env.MONGODB_TEST_URI ?? process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_TEST_URI or MONGODB_URI is required');
    process.exit(1);
  }

  await mongoose.connect(uri, { dbName });
  const db = mongoose.connection.db!;
  const collections = await db.listCollections().toArray();
  const snapshot: Record<string, unknown[]> = {};

  for (const col of collections) {
    snapshot[col.name] = await db.collection(col.name).find({}).toArray();
  }

  const hash = sha256Hex(JSON.stringify(snapshot));
  console.log(
    JSON.stringify({
      status: 'OK',
      database: dbName,
      collectionCount: collections.length,
      snapshotSha256: hash,
    })
  );
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err?.message ?? err);
  process.exit(1);
});
