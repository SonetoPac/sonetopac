import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin, requireAuth } from '@/modules/auth/session';
import { ApartmentModel, AuditLogModel } from '@/modules/models';
import { AppError } from '@/lib/errors';

const createSchema = z.object({
  block: z.string().trim().max(20).optional().default(''),
  number: z.string().trim().min(1).max(20),
});

export async function GET(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim().toUpperCase() ?? '';
    const status = searchParams.get('status') === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

    const query: Record<string, unknown> = {
      condominiumId: auth.condominiumId,
      status,
    };
    if (search) {
      query.$or = [
        { number: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
        { block: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
      ];
    }

    const items = await ApartmentModel.find(query)
      .sort({ block: 1, number: 1 })
      .limit(200)
      .lean();

    return jsonSuccess({ items }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAdmin();
    const body = createSchema.parse(await request.json());

    const block = body.block.toUpperCase();
    const number = body.number.toUpperCase();

    const exists = await ApartmentModel.findOne({
      condominiumId: auth.condominiumId,
      block,
      number,
    }).lean();
    if (exists) {
      throw new AppError('CONFLICT', 'Apartamento já cadastrado.');
    }

    const created = await ApartmentModel.create({
      condominiumId: auth.condominiumId,
      block,
      number,
      status: 'ACTIVE',
    });

    await AuditLogModel.create({
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'APARTMENT_CREATED',
      resourceType: 'APARTMENT',
      resourceId: String(created._id),
      changes: { block, number },
      requestId,
    });

    return jsonSuccess(created, 201, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
