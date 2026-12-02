import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';
import { PickupModel } from '@/modules/models';
import { AppError } from '@/lib/errors';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const { id } = await context.params;
    const pickup = await PickupModel.findOne({
      _id: id,
      condominiumId: auth.condominiumId,
    }).lean();
    if (!pickup) throw new AppError('NOT_FOUND', 'Comprovante de retirada não encontrado.');
    return jsonSuccess(pickup, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
