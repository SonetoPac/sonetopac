import { z } from 'zod';
import { connectDB } from '@/lib/db/connection';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';
import { ApartmentModel, ResidentModel } from '@/modules/models';
import { matchResidents } from '@/lib/smart-labels/matcher';

const matchSchema = z.object({
  recipientName: z.string().max(120).optional(),
  apartment: z.string().max(20).optional(),
});

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const body = matchSchema.parse(await request.json());

    await connectDB();

    const [apartments, residents] = await Promise.all([
      ApartmentModel.find({ condominiumId: auth.condominiumId })
        .select('_id number')
        .lean(),
      ResidentModel.find({ condominiumId: auth.condominiumId, active: true })
        .select('_id name apartmentId active')
        .lean(),
    ]);

    const aptMap = new Map<string, string>();
    for (const a of apartments) {
      aptMap.set(String(a._id), String(a.number ?? ''));
    }

    const records = residents.map((r) => ({
      id: String(r._id),
      name: String(r.name ?? ''),
      apartmentId: String(r.apartmentId ?? ''),
      apartmentNumber: aptMap.get(String(r.apartmentId ?? '')) ?? '',
      active: Boolean(r.active),
    }));

    const result = matchResidents(body, records);
    return jsonSuccess(result, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
