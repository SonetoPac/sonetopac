import { connectDB } from '@/lib/db/connection';
import { withTransaction } from '@/lib/db/transaction';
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
    const settingsList = await SettingsModel.find({ whatsappNotificationsEnabled: true })
      .select('condominiumId reminderIntervalsDays')
      .lean();
    const now = new Date();
    const templateName = env.WHATSAPP_TEMPLATE_NAME === PACKAGE_ARRIVED_TEMPLATE.name
      ? LEGACY_PICKUP_REMINDER_TEMPLATE
      : env.WHATSAPP_TEMPLATE_NAME;
    let queued = 0;

    for (const s of settingsList) {
      for (const days of s.reminderIntervalsDays ?? [1, 3, 7]) {
        const cutoff = new Date(now.getTime() - days * 86_400_000);
        const pkgs = await PackageModel.find({
          condominiumId: s.condominiumId,
          status: 'AWAITING_PICKUP',
          receivedAt: { $lte: cutoff },
          residentId: { $exists: true },
        })
          .limit(50)
          .select('residentId')
          .lean();
        if (!pkgs.length) continue;

        const candidates = pkgs.map((pkg) => {
          const dedupeKey = `pkg_reminder:${String(pkg._id)}:${days}d`;
          return { pkg, dedupeKey, outboxKey: `outbox:${dedupeKey}` };
        });
        const existing = await OutboxEventModel.find({
          dedupeKey: { $in: candidates.map(({ outboxKey }) => outboxKey) },
        }).select('dedupeKey').lean();
        const scheduled = new Set(existing.map((event) => event.dedupeKey));
        const unscheduled = candidates.filter(({ outboxKey }) => !scheduled.has(outboxKey));
        if (!unscheduled.length) continue;

        const eligible = await ResidentModel.find({
          _id: { $in: unscheduled.map(({ pkg }) => pkg.residentId) },
          condominiumId: s.condominiumId,
          status: 'ACTIVE',
          'whatsappOptIn.enabled': true,
          phoneE164: { $type: 'string', $ne: '' },
        }).select('_id').lean();
        const eligibleIds = new Set(eligible.map((resident) => String(resident._id)));

        for (const { pkg, dedupeKey, outboxKey } of unscheduled) {
          if (!eligibleIds.has(String(pkg.residentId))) continue;
          const created = await withTransaction(async (session) => {
            const notif = await NotificationModel.findOneAndUpdate(
              { condominiumId: s.condominiumId, dedupeKey },
              { $setOnInsert: {
                packageId: pkg._id,
                residentId: pkg.residentId,
                purpose: 'PICKUP_REMINDER',
                templateName,
                templateLanguage: env.WHATSAPP_TEMPLATE_LANGUAGE,
                status: 'PENDING',
                createdAt: now,
                updatedAt: now,
              } },
              { upsert: true, returnDocument: 'after', session, timestamps: false },
            );
            if (notif?.status !== 'PENDING') return false;

            const result = await OutboxEventModel.updateOne(
              { dedupeKey: outboxKey },
              { $setOnInsert: {
                condominiumId: s.condominiumId,
                eventType: 'SEND_PICKUP_REMINDER',
                referenceId: notif._id,
                status: 'PENDING',
                nextAttemptAt: now,
              } },
              { upsert: true, session },
            );
            return result.upsertedCount === 1;
          });
          if (created) queued += 1;
        }
      }
    }

    return jsonSuccess({ queued }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
