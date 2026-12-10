import { connectDB } from '@/lib/db/connection';
import { getEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { timingSafeEqualStrings } from '@/lib/security/crypto';
import {
  LEGACY_PICKUP_REMINDER_TEMPLATE,
  PACKAGE_ARRIVED_TEMPLATE,
} from '@/integrations/whatsapp/templates';
import {
  NotificationModel,
  OutboxEventModel,
  PackageModel,
  ResidentModel,
  SettingsModel,
} from '@/modules/models';

export async function GET(request: Request) {
  const requestId = createCorrelationId();
  try {
    const env = getEnv();
    const authHeader = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
    if (!authHeader || !timingSafeEqualStrings(authHeader, env.CRON_SECRET)) {
      throw new AppError('UNAUTHORIZED', 'Credencial de cron inválida.');
    }

    await connectDB();
    const settingsList = await SettingsModel.find({ whatsappNotificationsEnabled: true }).lean();
    let queued = 0;

    for (const s of settingsList) {
      for (const days of s.reminderIntervalsDays ?? [1, 3, 7]) {
        const cutoff = new Date(Date.now() - days * 86_400_000);
        const pkgs = await PackageModel.find({
          condominiumId: s.condominiumId,
          status: 'AWAITING_PICKUP',
          receivedAt: { $lte: cutoff },
          residentId: { $exists: true },
        })
          .limit(50)
          .lean();

        for (const pkg of pkgs) {
          const resident = await ResidentModel.findById(pkg.residentId).lean();
          if (!resident || !resident.whatsappOptIn?.enabled || !resident.phoneE164) continue;

          const dedupeKey = `pkg_reminder:${String(pkg._id)}:${days}d`;
          const exists = await NotificationModel.findOne({
            condominiumId: s.condominiumId,
            dedupeKey,
          }).lean();
          if (exists) continue;

          const notif = await NotificationModel.create({
            condominiumId: s.condominiumId,
            packageId: pkg._id,
            residentId: resident._id,
            purpose: 'PICKUP_REMINDER',
            templateName:
              env.WHATSAPP_TEMPLATE_NAME === PACKAGE_ARRIVED_TEMPLATE.name
                ? LEGACY_PICKUP_REMINDER_TEMPLATE
                : env.WHATSAPP_TEMPLATE_NAME,
            templateLanguage: env.WHATSAPP_TEMPLATE_LANGUAGE,
            status: 'PENDING',
            dedupeKey,
          });

          await OutboxEventModel.create({
            condominiumId: s.condominiumId,
            eventType: 'SEND_PICKUP_REMINDER',
            referenceId: notif._id,
            dedupeKey: `outbox:${dedupeKey}`,
            status: 'PENDING',
            nextAttemptAt: new Date(),
          });
          queued += 1;
        }
      }
    }

    return jsonSuccess({ queued }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
