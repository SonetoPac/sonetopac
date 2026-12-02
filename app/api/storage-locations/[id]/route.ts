import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { AuditLogModel, PackageModel, StorageLocationModel } from '@/modules/models';
import { AppError } from '@/lib/errors';

const patchSchema = z.object({
  description: z.string().trim().max(160).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAdmin();
    const { id } = await context.params;
    const body = patchSchema.parse(await request.json());

    const loc = await StorageLocationModel.findOne({
      _id: id,
      condominiumId: auth.condominiumId,
    });
    if (!loc) throw new AppError('NOT_FOUND', 'Localização não encontrada.');

    if (body.status === 'INACTIVE') {
      const inUse = await PackageModel.countDocuments({
        condominiumId: auth.condominiumId,
        storageLocationId: loc._id,
        status: { $in: ['RECEIVED', 'AWAITING_PICKUP', 'INCIDENT'] },
      });
      if (inUse > 0) {
        throw new AppError(
          'CONFLICT',
          'Não é possível inativar local com encomendas pendentes. Realoque-as antes.'
        );
      }
    }

    if (body.description !== undefined) loc.description = body.description;
    if (body.status !== undefined) loc.status = body.status;
    await loc.save();

    await AuditLogModel.create({
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'STORAGE_LOCATION_UPDATED',
      resourceType: 'STORAGE_LOCATION',
      resourceId: String(loc._id),
      changes: body,
      requestId,
    });

    return jsonSuccess(loc, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
