import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth, revokeAllUserSessions, createSession, setSessionCookie } from '@/modules/auth/session';
import { hashPassword, verifyPassword } from '@/lib/security/password';
import { assertSameOrigin } from '@/lib/security/csrf';
import { AppError } from '@/lib/errors';
import { AuditLogModel, UserModel } from '@/modules/models';

const schema = z.object({
  currentPassword: z.string().min(6),
  newPassword: z.string().min(8).max(200),
});

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    assertSameOrigin(request);
    const auth = await requireAuth();
    const body = schema.parse(await request.json());

    const user = await UserModel.findById(auth.userId);
    if (!user || !(await verifyPassword(body.currentPassword, user.passwordHash))) {
      throw new AppError('UNAUTHORIZED', 'Senha atual incorreta.');
    }

    user.passwordHash = await hashPassword(body.newPassword);
    user.mustChangePassword = false;
    await user.save();

    await revokeAllUserSessions(String(user._id));
    const refreshed = await UserModel.findById(user._id).lean();
    const { token, expiresAt } = await createSession({
      userId: String(user._id),
      condominiumId: String(user.condominiumId),
      sessionVersion: refreshed?.sessionVersion ?? user.sessionVersion + 1,
      mfaVerified: auth.mfaVerified,
    });
    await setSessionCookie(token, expiresAt);

    await AuditLogModel.create({
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'AUTH_PASSWORD_CHANGED',
      resourceType: 'USER',
      resourceId: auth.userId,
      requestId,
    });

    return jsonSuccess({ passwordChanged: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
