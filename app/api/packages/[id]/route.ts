import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';
import { NotificationModel, PackageEventModel, PackageModel } from '@/modules/models';
import { AppError } from '@/lib/errors';

const patchSchema = z.object({
  version: z.number().int().min(1),
  carrier: z.string().trim().max(80).optional(),
  trackingCode: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const { id } = await context.params;
    const pkg = await PackageModel.findOne({ _id: id, condominiumId: auth.condominiumId }).lean();
    if (!pkg) throw new AppError('NOT_FOUND', 'Encomenda não encontrada.');

    const notifications = await NotificationModel.find({
      packageId: pkg._id,
      condominiumId: auth.condominiumId,
    })
      .sort({ createdAt: 1, _id: 1 })
      .select('status purpose updatedAt lastErrorCode lastErrorMessage apartmentEmployeeId')
      .lean();

    return jsonSuccess({ package: pkg, notification: notifications[0] ?? null, notifications }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const { id } = await context.params;
    const body = patchSchema.parse(await request.json());

    const updated = await PackageModel.findOneAndUpdate(
      { _id: id, condominiumId: auth.condominiumId, version: body.version },
      {
        $set: {
          ...(body.carrier !== undefined ? { carrier: body.carrier } : {}),
          ...(body.trackingCode !== undefined ? { trackingCode: body.trackingCode } : {}),
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
        },
        $inc: { version: 1 },
      },
      { returnDocument: 'after' }
    ).lean();

    if (!updated) {
      throw new AppError('CONFLICT', 'Encomenda não encontrada ou alterada por outro usuário.');
    }

    await PackageEventModel.create({
      condominiumId: auth.condominiumId,
      packageId: updated._id,
      eventType: 'PACKAGE_METADATA_UPDATED',
      performedBy: auth.userId,
      source: 'USER',
      newState: { carrier: body.carrier, trackingCode: body.trackingCode, notes: body.notes },
      correlationId: requestId,
    });

    return jsonSuccess(updated, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
