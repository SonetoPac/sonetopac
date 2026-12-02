import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin, revokeAllUserSessions } from '@/modules/auth/session';
import { AuditLogModel, UserModel } from '@/modules/models';
import { AppError } from '@/lib/errors';

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAdmin();
    const { id } = await context.params;

    const user = await UserModel.findOne({ _id: id, condominiumId: auth.condominiumId });
    if (!user) throw new AppError('NOT_FOUND', 'Funcionário não encontrado.');

    if (user.role === 'ADMIN') {
      const activeAdmins = await UserModel.countDocuments({
        condominiumId: auth.condominiumId,
        role: 'ADMIN',
        status: 'ACTIVE',
      });
      if (activeAdmins <= 1) {
        throw new AppError(
          'CONFLICT',
          'Não é possível desativar o último administrador ativo do condomínio.'
        );
      }
    }

    user.status = 'INACTIVE';
    await user.save();
    await revokeAllUserSessions(String(user._id));

    await AuditLogModel.create({
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'USER_DEACTIVATED',
      resourceType: 'USER',
      resourceId: String(user._id),
      requestId,
    });

    return jsonSuccess({ deactivated: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
