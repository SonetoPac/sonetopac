import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { AuditLogModel, SettingsModel } from '@/modules/models';

const patchSchema = z.object({
  condominiumName: z.string().trim().min(2).max(120).optional(),
  timezone: z.string().trim().min(2).max(60).optional(),
  allowThirdPartyPickup: z.boolean().optional(),
  requireThirdPartyEvidence: z.boolean().optional(),
  whatsappNotificationsEnabled: z.boolean().optional(),
  reminderIntervalsDays: z.array(z.number().int().min(1).max(60)).max(10).optional(),
});

export async function GET() {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAdmin();
    let settings = await SettingsModel.findOne({ condominiumId: auth.condominiumId }).lean();
    if (!settings) {
      settings = await SettingsModel.create({
        condominiumId: auth.condominiumId,
        condominiumName: 'Condomínio Soneto',
      });
    }
    return jsonSuccess(settings, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function PATCH(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAdmin();
    const body = patchSchema.parse(await request.json());

    const updated = await SettingsModel.findOneAndUpdate(
      { condominiumId: auth.condominiumId },
      { $set: body, $inc: { version: 1 } },
      { upsert: true, returnDocument: 'after' }
    ).lean();

    await AuditLogModel.create({
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'SETTINGS_UPDATED',
      resourceType: 'SETTINGS',
      resourceId: String(auth.condominiumId),
      changes: body,
      requestId,
    });

    return jsonSuccess(updated, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
