import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { AuditLogModel, NotificationModel, ResidentModel } from '@/modules/models';
import { assertSameOrigin } from '@/lib/security/csrf';
import { AppError } from '@/lib/errors';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAdmin();
    const { id } = await context.params;
    const resident = await ResidentModel.findOne({
      _id: id,
      condominiumId: auth.condominiumId,
    }).lean();
    if (!resident) throw new AppError('NOT_FOUND', 'Morador não encontrado.');

    const notifications = await NotificationModel.find({
      condominiumId: auth.condominiumId,
      residentId: resident._id,
    })
      .select('purpose status createdAt')
      .lean();

    return jsonSuccess({ resident, notifications }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createCorrelationId();
  try {
    assertSameOrigin(request);
    const auth = await requireAdmin();
    const { id } = await context.params;

    const resident = await ResidentModel.findOne({
      _id: id,
      condominiumId: auth.condominiumId,
    });
    if (!resident) throw new AppError('NOT_FOUND', 'Morador não encontrado.');

    resident.name = 'Titular Anonimizado';
    resident.nameNormalized = 'titular anonimizado';
    resident.phoneE164 = undefined;
    resident.email = undefined;
    resident.status = 'INACTIVE';
    resident.whatsappOptIn = {
      enabled: false,
      revokedAt: new Date(),
      origin: 'LGPD_ANONYMIZATION',
      termVersion: 'v1',
    };
    await resident.save();

    await AuditLogModel.create({
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'LGPD_RESIDENT_ANONYMIZED',
      resourceType: 'RESIDENT',
      resourceId: String(resident._id),
      requestId,
    });

    return jsonSuccess({ anonymized: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
