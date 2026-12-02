import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin, revokeAllUserSessions } from '@/modules/auth/session';
import { SessionModel, UserModel } from '@/modules/models';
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

    const user = await UserModel.findOne({ _id: id, condominiumId: auth.condominiumId }).lean();
    if (!user) throw new AppError('NOT_FOUND', 'Usuário não encontrado.');

    const sessions = await SessionModel.find({
      userId: id,
      revokedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    })
      .select('createdAt lastActivityAt expiresAt mfaVerified')
      .sort({ lastActivityAt: -1 })
      .lean();

    return jsonSuccess({ items: sessions }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = createCorrelationId();
  try {
    assertSameOrigin(request);
    const auth = await requireAdmin();
    const { id } = await context.params;

    const user = await UserModel.findOne({ _id: id, condominiumId: auth.condominiumId }).lean();
    if (!user) throw new AppError('NOT_FOUND', 'Usuário não encontrado.');

    await revokeAllUserSessions(id);
    return jsonSuccess({ revoked: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
