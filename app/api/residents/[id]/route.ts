import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { AuditLogModel, ResidentModel } from '@/modules/models';
import { AppError } from '@/lib/errors';

const patchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  apartmentId: z.string().min(1).optional(),
  phoneE164: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/)
    .optional()
    .or(z.literal('')),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  whatsappOptInEnabled: z.boolean().optional(),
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

    const resident = await ResidentModel.findOne({
      _id: id,
      condominiumId: auth.condominiumId,
    });
    if (!resident) {
      throw new AppError('NOT_FOUND', 'Morador não encontrado.');
    }

    if (body.name !== undefined) {
      resident.name = body.name;
      resident.nameNormalized = body.name.toLowerCase();
    }
    if (body.apartmentId !== undefined) {
      resident.apartmentId = body.apartmentId as unknown as typeof resident.apartmentId;
    }
    if (body.phoneE164 !== undefined) {
      resident.phoneE164 = body.phoneE164 || undefined;
    }
    if (body.status !== undefined) {
      resident.status = body.status;
    }
    if (body.whatsappOptInEnabled !== undefined) {
      resident.whatsappOptIn = {
        ...resident.whatsappOptIn,
        enabled: body.whatsappOptInEnabled,
        ...(body.whatsappOptInEnabled
          ? { grantedAt: new Date(), revokedAt: undefined }
          : { revokedAt: new Date() }),
      };
    }

    await resident.save();

    await AuditLogModel.create({
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'RESIDENT_UPDATED',
      resourceType: 'RESIDENT',
      resourceId: String(resident._id),
      changes: body,
      requestId,
    });

    return jsonSuccess(resident, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
