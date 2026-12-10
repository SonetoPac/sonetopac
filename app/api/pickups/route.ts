import { z } from 'zod';
import { jsonError, jsonSuccess, requireIdempotencyKey } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';
import { confirmPickup } from '@/modules/pickups/service';
import { PickupModel } from '@/modules/models';
import { AppError } from '@/lib/errors';

const historySchema = z.object({
  date: z.string().regex(/^\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

export async function GET(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const { date, page } = historySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const query: Record<string, unknown> = { condominiumId: auth.condominiumId };
    if (date) {
      const [year, month = 1, day = 1] = date.split('-').map(Number);
      // Fortaleza local midnight is 03:00 UTC for the dates covered by SonetoPac.
      const start = new Date(Date.UTC(year, month - 1, day, 3));
      if (start.getUTCFullYear() !== year || start.getUTCMonth() !== month - 1 || start.getUTCDate() !== day) {
        throw new AppError('VALIDATION_ERROR', 'Informe uma data válida.');
      }
      const end = new Date(start);
      if (date.length === 4) end.setUTCFullYear(year + 1);
      else if (date.length === 7) end.setUTCMonth(month);
      else end.setUTCDate(day + 1);
      query.handedOverAt = { $gte: start, $lt: end };
    }
    const pageSize = 25;
    const receipts = await PickupModel.find(query)
      .select('protocol apartmentSnapshot receiverName receiverType handedOverAt')
      .sort({ handedOverAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize + 1)
      .lean();
    return jsonSuccess({ items: receipts.slice(0, pageSize), hasMore: receipts.length > pageSize }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}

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
