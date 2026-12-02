import mongoose from 'mongoose';
import { connectDB } from '@/lib/db/connection';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';

export async function GET() {
  const requestId = createCorrelationId();
  try {
    await requireAdmin();
    await connectDB();
    const admin = mongoose.connection.db?.admin();
    const ping = admin ? await admin.ping() : { ok: 0 };
    return jsonSuccess(
      {
        status: ping.ok === 1 ? 'ok' : 'degraded',
        mongodb: ping.ok === 1,
        timestamp: new Date().toISOString(),
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
