import { z } from 'zod';
import { Types } from 'mongoose';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { ApartmentEmployeeModel, ApartmentModel, AuditLogModel, ResidentModel } from '@/modules/models';
import { AppError } from '@/lib/errors';
import { withTransaction } from '@/lib/db/transaction';
import { assertSameOrigin } from '@/lib/security/csrf';

const patchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  apartmentId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  phoneE164: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/)
    .optional()
    .or(z.literal('')),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  email: z.string().trim().pipe(z.union([z.email(), z.literal('')])).optional(),
  type: z.enum(['OWNER', 'TENANT', 'DEPENDENT', 'OTHER']).optional(),
  whatsappOptInEnabled: z.boolean().optional(),
});

async function updateResident(
  request: Request,
  context: { params: Promise<{ id: string }> },
  remove = false
) {
  const requestId = createCorrelationId();
  try {
    assertSameOrigin(request);
    const auth = await requireAdmin();
    const { id } = await context.params;
    const body = remove ? { status: 'INACTIVE' as const } : patchSchema.parse(await request.json());
    if (!Types.ObjectId.isValid(id)) throw new AppError('NOT_FOUND', 'Morador não encontrado.');

    const resident = await withTransaction(async (session) => {
      const resident = await ResidentModel.findOne({
        _id: id,
        condominiumId: auth.condominiumId,
      }).session(session);
      if (!resident) throw new AppError('NOT_FOUND', 'Morador não encontrado.');

      const moved = body.apartmentId !== undefined && body.apartmentId.toLowerCase() !== String(resident.apartmentId);
      if (moved) {
        const apartment = await ApartmentModel.exists({
          _id: body.apartmentId, condominiumId: auth.condominiumId, status: 'ACTIVE',
        }).session(session);
        if (!apartment) throw new AppError('NOT_FOUND', 'Apartamento não encontrado.');
        resident.apartmentId = body.apartmentId;
      }
      if (body.name !== undefined) {
        resident.name = body.name;
        resident.nameNormalized = body.name.toLowerCase();
      }
      if (body.phoneE164 !== undefined) resident.phoneE164 = body.phoneE164 || undefined;
      if (body.email !== undefined) resident.email = body.email || undefined;
      if (body.type !== undefined) resident.type = body.type;
      if (body.status !== undefined) resident.status = body.status;
      if (body.whatsappOptInEnabled !== undefined || !resident.phoneE164 || resident.status !== 'ACTIVE') {
        const enabled = Boolean(body.whatsappOptInEnabled && resident.phoneE164 && resident.status === 'ACTIVE');
        if (enabled !== Boolean(resident.whatsappOptIn?.enabled)) {
          resident.set('whatsappOptIn.enabled', enabled);
          resident.set('whatsappOptIn.revokedAt', enabled ? undefined : new Date());
          if (enabled) resident.set('whatsappOptIn.grantedAt', new Date());
        }
      }
      await resident.save({ session });
      if (moved || resident.status === 'INACTIVE') {
        await ApartmentEmployeeModel.updateMany(
          { condominiumId: auth.condominiumId, notificationResidentIds: resident._id },
          { $pull: { notificationResidentIds: resident._id } },
          { session }
        );
      }
      await AuditLogModel.create([{
        condominiumId: auth.condominiumId,
        actorId: auth.userId,
        actorRole: auth.role,
        action: remove ? 'RESIDENT_REMOVED' : 'RESIDENT_UPDATED',
        resourceType: 'RESIDENT',
        resourceId: String(resident._id),
        changes: { apartmentId: resident.apartmentId, status: resident.status, fields: Object.keys(body) },
        requestId,
      }], { session });
      return resident;
    });

    return jsonSuccess(resident, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return updateResident(request, context);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  return updateResident(request, context, true);
}
