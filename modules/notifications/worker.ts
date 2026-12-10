import crypto from 'node:crypto';
import {
  ApartmentEmployeeModel,
  NotificationAttemptModel,
  NotificationModel,
  OutboxEventModel,
  PackageModel,
  ResidentModel,
  SettingsModel,
} from '@/modules/models';
import { getWhatsAppAdapter } from '@/integrations/whatsapp';
import {
  LEGACY_PICKUP_REMINDER_TEMPLATE,
  PACKAGE_ARRIVED_TEMPLATE,
} from '@/integrations/whatsapp/templates';
import { getEnv } from '@/lib/env';
import { createPickupToken } from '@/modules/packages/pickup-link';

const LEASE_MS = 60_000;

export async function processOutboxBatch(limit = 10, dedupeKey?: string | RegExp): Promise<{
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
        ...(dedupeKey ? { dedupeKey } : {}),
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

    if (['ACCEPTED', 'SENT', 'DELIVERED', 'READ'].includes(notification.status)) {
      await OutboxEventModel.updateOne(
        { _id: event._id, claimToken },
        { $set: { status: 'COMPLETED' }, $unset: { leaseUntil: 1, claimToken: 1 } }
      );
      completed += 1;
      continue;
    }

    const [pkg, resident, settings, employee] = await Promise.all([
      PackageModel.findById(notification.packageId).lean(),
      ResidentModel.findById(notification.residentId).lean(),
      SettingsModel.findOne({ condominiumId: notification.condominiumId })
        .select('whatsappNotificationsEnabled').lean(),
      notification.apartmentEmployeeId
        ? ApartmentEmployeeModel.findOne({
            _id: notification.apartmentEmployeeId,
            condominiumId: notification.condominiumId,
            status: 'ACTIVE',
            whatsappOptInAt: { $type: 'date' },
            notificationResidentIds: notification.residentId,
          }).lean()
        : null,
    ]);

    const toPhoneE164 = notification.apartmentEmployeeId
      ? (pkg && employee && String(employee.apartmentId) === String(pkg.apartmentId)
          ? employee.phoneE164
          : undefined)
      : resident?.whatsappOptIn?.enabled && resident.phoneE164;
    // Revalidate eligibility immediately before dispatch
    const isEligible =
      pkg &&
      pkg.status === 'AWAITING_PICKUP' &&
      String(pkg.condominiumId) === String(notification.condominiumId) &&
      String(pkg.residentId) === String(notification.residentId) &&
      resident &&
      resident.status === 'ACTIVE' &&
      String(resident.condominiumId) === String(notification.condominiumId) &&
      String(resident.apartmentId) === String(pkg.apartmentId) &&
      settings?.whatsappNotificationsEnabled !== false &&
      toPhoneE164;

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

    // Upgrade queued arrival notices, including retries created before the template change.
    const isArrival = notification.purpose === 'PACKAGE_ARRIVED';
    const templateName = isArrival
      ? getEnv().WHATSAPP_ARRIVAL_TEMPLATE_NAME
      : notification.templateName === PACKAGE_ARRIVED_TEMPLATE.name
        ? LEGACY_PICKUP_REMINDER_TEMPLATE
        : notification.templateName;
    const templateLanguage = isArrival ? PACKAGE_ARRIVED_TEMPLATE.language : notification.templateLanguage;
    if (templateName !== notification.templateName || templateLanguage !== notification.templateLanguage) {
      await NotificationModel.updateOne(
        { _id: notification._id },
        { $set: { templateName, templateLanguage } }
      );
    }

    const adapter = getWhatsAppAdapter();
    const message = {
      toPhoneE164,
      recipientName: resident.name,
      protocol: pkg.protocol,
    };
    const outcome = isArrival
      ? await adapter.sendPackageArrived({ ...message, pickupToken: createPickupToken(String(pkg._id)) })
      : await adapter.sendPickupReminder({
          ...message,
          apartmentLabel: [pkg.apartmentSnapshot.block, pkg.apartmentSnapshot.number].filter(Boolean).join(' - '),
          templateName,
          templateLanguage,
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
        {
          $set: {
            status: 'ACCEPTED',
            providerMessageId: outcome.providerMessageId,
            templateName: outcome.templateName ?? templateName,
          },
        }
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
