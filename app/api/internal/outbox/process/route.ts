import { connectDB } from '@/lib/db/connection';
import { getEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { timingSafeEqualStrings } from '@/lib/security/crypto';
import { processOutboxBatch } from '@/modules/notifications/worker';

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    const env = getEnv();
    const authHeader = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
    if (!authHeader || !timingSafeEqualStrings(authHeader, env.QUEUE_SECRET)) {
      throw new AppError('UNAUTHORIZED', 'Credencial de serviço inválida.');
    }

    await connectDB();
    const summary = await processOutboxBatch(20);
    return jsonSuccess(summary, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
