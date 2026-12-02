import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin, requireAuth } from '@/modules/auth/session';
import { AuditLogModel, StorageLocationModel } from '@/modules/models';
import { AppError } from '@/lib/errors';

const createSchema = z.object({
  code: z.string().trim().min(1).max(30),
  description: z.string().trim().max(160).optional(),
});

export async function GET() {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const items = await StorageLocationModel.find({
      condominiumId: auth.condominiumId,
      status: 'ACTIVE',
    })
      .sort({ code: 1 })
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
    const code = body.code.toUpperCase();

    const exists = await StorageLocationModel.findOne({
      condominiumId: auth.condominiumId,
      code,
    }).lean();
    if (exists) {
      throw new AppError('CONFLICT', 'Código de localização já cadastrado.');
    }

    const created = await StorageLocationModel.create({
      condominiumId: auth.condominiumId,
      code,
      description: body.description,
      status: 'ACTIVE',
    });

    await AuditLogModel.create({
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'STORAGE_LOCATION_CREATED',
      resourceType: 'STORAGE_LOCATION',
      resourceId: String(created._id),
      changes: { code },
      requestId,
    });

    return jsonSuccess(created, 201, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
