import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';
import { AuditLogModel, PackageEventModel, PackageModel } from '@/modules/models';
import { assertPackageTransition, type PackageStatus } from '@/modules/packages/state-machine';
import { AppError } from '@/lib/errors';

const schema = z.object({ reason: z.string().trim().min(3).max(300) });

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const { id } = await context.params;
    const body = schema.parse(await request.json());

    const pkg = await PackageModel.findOne({ _id: id, condominiumId: auth.condominiumId });
    if (!pkg) throw new AppError('NOT_FOUND', 'Encomenda não encontrada.');

    const prev = pkg.status as PackageStatus;
    assertPackageTransition(prev, 'AWAITING_PICKUP', auth.role);

    pkg.status = 'AWAITING_PICKUP';
    pkg.version += 1;
    await pkg.save();

    await PackageEventModel.create({
      condominiumId: auth.condominiumId,
      packageId: pkg._id,
      eventType: 'PACKAGE_INCIDENT_RESOLVED',
      performedBy: auth.userId,
      source: 'USER',
      previousState: { status: prev },
      newState: { status: 'AWAITING_PICKUP' },
      reason: body.reason,
      correlationId: requestId,
    });

    await AuditLogModel.create({
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'PACKAGE_INCIDENT_RESOLVED',
      resourceType: 'PACKAGE',
      resourceId: String(pkg._id),
      reason: body.reason,
      requestId,
    });

    return jsonSuccess({ status: pkg.status }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
