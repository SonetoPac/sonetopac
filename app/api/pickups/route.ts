import { jsonError, jsonSuccess, requireIdempotencyKey } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';
import { confirmPickup } from '@/modules/pickups/service';

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const idempotencyKey = requireIdempotencyKey(request);
    const body = await request.json();
    const result = await confirmPickup(auth, body, idempotencyKey, requestId);
    return jsonSuccess(result.data, result.statusCode, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
