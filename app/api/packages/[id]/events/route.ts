import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';
import { PackageEventModel, PackageModel } from '@/modules/models';
import { AppError } from '@/lib/errors';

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

    const events = await PackageEventModel.find({
      condominiumId: auth.condominiumId,
      packageId: id,
    })
      .sort({ createdAt: 1, _id: 1 })
      .lean();

    return jsonSuccess({ items: events }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
