import 'dotenv/config';
import mongoose from 'mongoose';

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.log('MONGODB_PING: SKIPPED (MONGODB_URI not set)');
    process.exit(0);
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });
    const admin = mongoose.connection.db?.admin();
    if (!admin) {
      throw new Error('Database admin interface unavailable');
    }
    const pingResult = await admin.ping();
    let isReplicaSet = false;
    try {
      const status = await admin.command({ hello: 1 });
      isReplicaSet = Boolean(status.setName);
    } catch {
      isReplicaSet = false;
    }
    console.log(
      JSON.stringify({
        status: 'OK',
        ping: pingResult.ok === 1,
        isReplicaSet,
      })
    );
    await mongoose.disconnect();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    // Redact any URI credentials if present
    const safeMessage = message.replace(/mongodb(\+srv)?:\/\/[^@]+@/gi, 'mongodb$1://***:***@');
    console.error(JSON.stringify({ status: 'FAILED', error: safeMessage }));
    process.exit(1);
  }
}

main();
