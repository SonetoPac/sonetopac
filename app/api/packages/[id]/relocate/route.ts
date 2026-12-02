import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';
import { PackageEventModel, PackageModel, StorageLocationModel } from '@/modules/models';
import { AppError } from '@/lib/errors';

const relocateSchema = z.object({
  storageLocationId: z.string().min(1),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const { id } = await context.params;
    const body = relocateSchema.parse(await request.json());

    const loc = await StorageLocationModel.findOne({
      _id: body.storageLocationId,
      condominiumId: auth.condominiumId,
      status: 'ACTIVE',
    }).lean();
    if (!loc) throw new AppError('NOT_FOUND', 'Localização não encontrada.');

    const pkg = await PackageModel.findOne({ _id: id, condominiumId: auth.condominiumId });
    if (!pkg) throw new AppError('NOT_FOUND', 'Encomenda não encontrada.');

    const previousCode = pkg.storageLocationCodeSnapshot ?? null;
    pkg.storageLocationId = loc._id;
    pkg.storageLocationCodeSnapshot = loc.code;
    pkg.version += 1;
    await pkg.save();

    await PackageEventModel.create({
      condominiumId: auth.condominiumId,
      packageId: pkg._id,
      eventType: 'PACKAGE_RELOCATED',
      performedBy: auth.userId,
      source: 'USER',
      previousState: { storageLocationCode: previousCode },
      newState: { storageLocationCode: loc.code },
      correlationId: requestId,
    });

    return jsonSuccess({ storageLocationCode: loc.code }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
