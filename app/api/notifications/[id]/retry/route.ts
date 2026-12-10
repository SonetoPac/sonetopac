import { after } from 'next/server';
import { dispatchPackageArrival } from '@/integrations/queue/whatsapp-arrival';
import { withTransaction } from '@/lib/db/transaction';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { NotificationModel, OutboxEventModel } from '@/modules/models';
import { AppError } from '@/lib/errors';
import { assertSameOrigin } from '@/lib/security/csrf';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createCorrelationId();
  try {
    assertSameOrigin(request);
    const auth = await requireAdmin();
    const { id } = await context.params;

    const result = await withTransaction(async (session) => {
      const notif = await NotificationModel.findOne({
        _id: id,
        condominiumId: auth.condominiumId,
      }).session(session);
      if (!notif) throw new AppError('NOT_FOUND', 'Notificação não encontrada.');

      if (notif.status !== 'FAILED') {
        throw new AppError('CONFLICT', 'Apenas notificações com falha confirmada podem ser reenviadas.');
      }

      const event = await OutboxEventModel.findOne({
        condominiumId: auth.condominiumId,
        referenceId: notif._id,
        status: { $in: ['FAILED', 'COMPLETED'] },
      }).session(session);
      if (!event) throw new AppError('CONFLICT', 'O envio anterior ainda está sendo registrado ou não pode ser reenviado.');

      notif.set({ status: 'PENDING', providerMessageId: undefined, lastErrorCode: undefined, lastErrorMessage: undefined });
      event.set({
        status: 'PENDING', nextAttemptAt: new Date(), maxAttempts: event.attempts + 5,
        leaseUntil: undefined, claimToken: undefined, lastError: undefined,
      });
      await notif.save({ session });
      await event.save({ session });
      return {
        packageId: String(notif.packageId),
        retryId: `${id}:${event.attempts}`,
        arrival: notif.purpose === 'PACKAGE_ARRIVED',
      };
    });

    if (result.arrival) after(() => dispatchPackageArrival(result.packageId, requestId, result.retryId));
    return jsonSuccess({ queuedForRetry: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
