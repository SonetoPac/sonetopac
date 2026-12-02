import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { NotificationModel, OutboxEventModel } from '@/modules/models';
import { AppError } from '@/lib/errors';

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAdmin();
    const { id } = await context.params;

    const notif = await NotificationModel.findOne({
      _id: id,
      condominiumId: auth.condominiumId,
    });
    if (!notif) throw new AppError('NOT_FOUND', 'Notificação não encontrada.');

    if (notif.status === 'UNKNOWN') {
      throw new AppError(
        'CONFLICT',
        'Notificação em estado UNKNOWN requer reconciliação antes de reenvio.'
      );
    }
    if (notif.status !== 'FAILED') {
      throw new AppError('CONFLICT', 'Apenas notificações com falha podem ser reenviadas.');
    }

    notif.status = 'PENDING';
    await notif.save();

    await OutboxEventModel.updateOne(
      { referenceId: notif._id },
      { $set: { status: 'PENDING', nextAttemptAt: new Date() }, $unset: { leaseUntil: 1, claimToken: 1 } }
    );

    return jsonSuccess({ queuedForRetry: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
