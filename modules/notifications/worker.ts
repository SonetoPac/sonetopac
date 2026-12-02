import crypto from 'node:crypto';
import {
  MediaAssetModel,
  NotificationAttemptModel,
  NotificationModel,
  OutboxEventModel,
  PackageModel,
  ResidentModel,
} from '@/modules/models';
import { getStorageAdapter } from '@/integrations/storage';
import { getWhatsAppAdapter } from '@/integrations/whatsapp';

const LEASE_MS = 60_000;

export async function processOutboxBatch(limit = 10): Promise<{
  claimed: number;
  completed: number;
  failed: number;
  skipped: number;
}> {
  let claimed = 0;
  let completed = 0;
  let failed = 0;
  let skipped = 0;

  for (let i = 0; i < limit; i++) {
    const now = new Date();
    const claimToken = crypto.randomUUID();
    const leaseUntil = new Date(now.getTime() + LEASE_MS);

    const event = await OutboxEventModel.findOneAndUpdate(
      {
        $or: [
          { status: 'PENDING', nextAttemptAt: { $lte: now } },
          { status: 'PROCESSING', leaseUntil: { $lte: now } },
        ],
      },
      {
        $set: {
          status: 'PROCESSING',
          leaseUntil,
          claimToken,
        },
        $inc: { attempts: 1 },
      },
      { sort: { nextAttemptAt: 1 }, returnDocument: 'after' }
    );

    if (!event) break;
    claimed += 1;

    const notification = await NotificationModel.findById(event.referenceId);
    if (!notification) {
      await OutboxEventModel.updateOne(
        { _id: event._id, claimToken },
        { $set: { status: 'FAILED', lastError: 'Notification not found' } }
      );
      failed += 1;
      continue;
    }

    const pkg = await PackageModel.findById(notification.packageId).lean();
    const resident = await ResidentModel.findById(notification.residentId).lean();

    // Revalidate eligibility immediately before dispatch
    const isEligible =
      pkg &&
      pkg.status === 'AWAITING_PICKUP' &&
      resident &&
      resident.status === 'ACTIVE' &&
      String(resident.apartmentId) === String(pkg.apartmentId) &&
      Boolean(resident.whatsappOptIn?.enabled) &&
      Boolean(resident.phoneE164);

    if (!isEligible) {
      await NotificationModel.updateOne(
        { _id: notification._id },
        { $set: { status: 'SKIPPED', lastErrorMessage: 'Inelegível no momento do envio' } }
      );
      await OutboxEventModel.updateOne(
        { _id: event._id, claimToken },
        { $set: { status: 'CANCELLED', lastError: 'Ineligible at dispatch' } }
      );
      skipped += 1;
      continue;
    }

    const firstPhotoId = pkg.photoIds?.[0];
    const asset = firstPhotoId ? await MediaAssetModel.findById(firstPhotoId).lean() : null;
    if (!asset) {
      await NotificationModel.updateOne(
        { _id: notification._id },
        { $set: { status: 'FAILED', lastErrorMessage: 'Foto da encomenda ausente' } }
      );
      await OutboxEventModel.updateOne(
        { _id: event._id, claimToken },
        { $set: { status: 'FAILED', lastError: 'Missing photo asset' } }
      );
      failed += 1;
      continue;
    }

    const storage = getStorageAdapter();
    const photoBuffer = await storage.getObjectBuffer(asset.objectKey);
    const aptLabel = pkg.apartmentSnapshot.block
      ? `${pkg.apartmentSnapshot.block} - ${pkg.apartmentSnapshot.number}`
      : pkg.apartmentSnapshot.number;

    const adapter = getWhatsAppAdapter();
    const outcome = await adapter.sendPackageArrived({
      toPhoneE164: resident.phoneE164!,
      recipientName: resident.name,
      apartmentLabel: aptLabel,
      protocol: pkg.protocol,
      photoBuffer,
      photoMimeType: asset.mimeType,
      templateName: notification.templateName,
      templateLanguage: notification.templateLanguage,
    });

    await NotificationAttemptModel.create({
      condominiumId: notification.condominiumId,
      notificationId: notification._id,
      attemptNumber: event.attempts,
      providerMessageId: outcome.kind === 'ACCEPTED' ? outcome.providerMessageId : undefined,
      outcome: outcome.kind,
      errorCode: 'code' in outcome ? outcome.code : undefined,
      errorMessage: 'message' in outcome ? outcome.message : 'reason' in outcome ? outcome.reason : undefined,
    });

    if (outcome.kind === 'ACCEPTED') {
      await NotificationModel.updateOne(
        { _id: notification._id },
        { $set: { status: 'ACCEPTED', providerMessageId: outcome.providerMessageId } }
      );
      await OutboxEventModel.updateOne(
        { _id: event._id, claimToken },
        { $set: { status: 'COMPLETED' }, $unset: { leaseUntil: 1, claimToken: 1 } }
      );
      completed += 1;
    } else if (outcome.kind === 'INDETERMINATE') {
      // Never blind-retry indeterminate timeout
      await NotificationModel.updateOne(
        { _id: notification._id },
        { $set: { status: 'UNKNOWN', lastErrorMessage: outcome.reason } }
      );
      await OutboxEventModel.updateOne(
        { _id: event._id, claimToken },
        { $set: { status: 'UNKNOWN', lastError: outcome.reason } }
      );
      failed += 1;
    } else if (outcome.kind === 'RETRYABLE_ERROR' && event.attempts < event.maxAttempts) {
      const backoffSec = outcome.retryAfterSeconds ?? Math.min(300, Math.pow(2, event.attempts) * 5);
      const nextAttemptAt = new Date(Date.now() + backoffSec * 1000);
      await OutboxEventModel.updateOne(
        { _id: event._id, claimToken },
        {
          $set: { status: 'PENDING', nextAttemptAt, lastError: outcome.message },
          $unset: { leaseUntil: 1, claimToken: 1 },
        }
      );
      failed += 1;
    } else {
      await NotificationModel.updateOne(
        { _id: notification._id },
        {
          $set: {
            status: 'FAILED',
            lastErrorCode: 'code' in outcome ? outcome.code : 'MAX_ATTEMPTS',
            lastErrorMessage: 'message' in outcome ? outcome.message : 'Falha permanente',
          },
        }
      );
      await OutboxEventModel.updateOne(
        { _id: event._id, claimToken },
        { $set: { status: 'FAILED', lastError: 'Permanent failure' } }
      );
      failed += 1;
    }
  }

  return { claimed, completed, failed, skipped };
}
