import 'server-only';
import { send } from '@vercel/queue';
import { z } from 'zod';
import { connectDB } from '@/lib/db/connection';
import { logEvent } from '@/lib/logger';
import { OutboxEventModel } from '@/modules/models';
import { processOutboxBatch } from '@/modules/notifications/worker';

const WHATSAPP_ARRIVAL_TOPIC = 'whatsapp-package-arrival';
const messageSchema = z.object({ packageId: z.string().regex(/^[a-f0-9]{24}$/) });

export class ArrivalPendingError extends Error {
  constructor(readonly retryAfterSeconds: number) {
    super('WhatsApp arrival notice is pending');
  }
}

export function arrivalOutboxKey(packageId: string): string {
  return `outbox:pkg_arrived:${packageId}`;
}

function arrivalOutboxKeys(packageId: string): RegExp {
  return new RegExp(`^${arrivalOutboxKey(packageId)}(?:$|:employee:[a-f0-9]{24}$)`);
}

export async function dispatchPackageArrival(
  packageId: string, requestId: string, retryId?: string
): Promise<void> {
  const dedupeKey = arrivalOutboxKey(packageId);
  if (process.env.VERCEL_ENV === 'production') {
    try {
      await send(WHATSAPP_ARRIVAL_TOPIC, { packageId }, {
        idempotencyKey: retryId ? `${dedupeKey}:retry:${retryId}` : dedupeKey,
      });
      return;
    } catch (error) {
      logEvent('warn', 'WhatsApp queue publish failed', {
        requestId,
        errorName: error instanceof Error ? error.name : 'UnknownError',
      });
    }
  }

  await processOutboxBatch(10, arrivalOutboxKeys(packageId));
}

export async function processQueuedPackageArrival(message: unknown): Promise<void> {
  const parsed = messageSchema.safeParse(message);
  if (!parsed.success) return;

  await connectDB();
  const dedupeKey = arrivalOutboxKeys(parsed.data.packageId);
  await processOutboxBatch(10, dedupeKey);

  const pending = await OutboxEventModel.findOne({
    dedupeKey,
    status: { $in: ['PENDING', 'PROCESSING'] },
  }).sort({ nextAttemptAt: 1 }).select('status nextAttemptAt leaseUntil').lean();
  if (!pending) return;

  const retryAt = pending.status === 'PROCESSING' ? pending.leaseUntil : pending.nextAttemptAt;
  const delay = retryAt ? Math.ceil((retryAt.getTime() - Date.now()) / 1000) : 10;
  throw new ArrivalPendingError(Math.max(1, delay));
}
