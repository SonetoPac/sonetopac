import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { ApartmentModel, AuditLogModel } from '@/modules/models';
import { AppError } from '@/lib/errors';

const patchSchema = z.object({
  block: z.string().trim().max(20).optional(),
  number: z.string().trim().min(1).max(20).optional(),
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

    const apt = await ApartmentModel.findOne({
      _id: id,
      condominiumId: auth.condominiumId,
    });
    if (!apt) {
      throw new AppError('NOT_FOUND', 'Apartamento não encontrado.');
    }

    if (body.block !== undefined) apt.block = body.block.toUpperCase();
    if (body.number !== undefined) apt.number = body.number.toUpperCase();
    if (body.status !== undefined) apt.status = body.status;
    await apt.save();

    await AuditLogModel.create({
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'APARTMENT_UPDATED',
      resourceType: 'APARTMENT',
      resourceId: String(apt._id),
      changes: body,
      requestId,
    });

    return jsonSuccess(apt, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
