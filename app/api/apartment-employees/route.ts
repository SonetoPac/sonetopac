import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { assertSameOrigin } from '@/lib/security/csrf';
import { apartmentEmployeeIdSchema, saveApartmentEmployee } from '@/modules/apartment-employees/service';
import { requireAdmin, requireAuth } from '@/modules/auth/session';
import { ApartmentEmployeeModel } from '@/modules/models';

export async function GET(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const params = new URL(request.url).searchParams;
    const value = params.get('apartmentId');
    const apartmentId = value || auth.role !== 'ADMIN' ? apartmentEmployeeIdSchema.parse(value) : undefined;
    const page = z.coerce.number().int().min(1).max(10_000).parse(params.get('page') ?? 1);
    const query = ApartmentEmployeeModel.find({
      condominiumId: auth.condominiumId,
      status: 'ACTIVE',
      ...(apartmentId ? { apartmentId } : {}),
    }).sort({ name: 1, _id: 1 });
    if (auth.role !== 'ADMIN') query.select('name apartmentId');
    if (!apartmentId) query.skip((page - 1) * 100).limit(101);
    const docs = await query.lean();
    return jsonSuccess({
      items: apartmentId ? docs : docs.slice(0, 100),
      hasMore: !apartmentId && docs.length > 100,
    }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    assertSameOrigin(request);
    const auth = await requireAdmin();
    return jsonSuccess(await saveApartmentEmployee(auth, await request.json(), requestId), 201, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
