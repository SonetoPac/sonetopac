import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { processOutboxBatch } from '@/modules/notifications/worker';

export async function POST() {
  const requestId = createCorrelationId();
  try {
    await requireAdmin();
    const summary = await processOutboxBatch(20);
    return jsonSuccess(summary, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
