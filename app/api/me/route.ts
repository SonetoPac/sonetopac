import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';

export async function GET() {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    return jsonSuccess(
      {
        userId: auth.userId,
        condominiumId: auth.condominiumId,
        name: auth.name,
        loginIdentifier: auth.loginIdentifier,
        role: auth.role,
        mfaEnabled: auth.mfaEnabled,
        mfaVerified: auth.mfaVerified,
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
