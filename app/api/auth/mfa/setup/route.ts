import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAuth } from '@/modules/auth/session';
import { AppError } from '@/lib/errors';
import { getEnv } from '@/lib/env';
import { encryptSecret } from '@/lib/security/crypto';
import { generateRecoveryCodes, generateTotpSecret } from '@/lib/security/totp';
import { UserModel } from '@/modules/models';

export async function POST() {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    if (auth.role !== 'ADMIN') {
      throw new AppError('FORBIDDEN', 'MFA administrativo exclusivo para administradores.');
    }

    const secret = generateTotpSecret();
    const { plain, hashes } = generateRecoveryCodes(6);
    const env = getEnv();

    await UserModel.updateOne(
      { _id: auth.userId },
      {
        $set: {
          mfaSecretEncrypted: encryptSecret(secret, env.MFA_ENCRYPTION_KEY),
          mfaRecoveryCodeHashes: hashes,
          mfaEnabled: true,
        },
      }
    );

    const otpauthUrl = `otpauth://totp/SonetoPac:${encodeURIComponent(
      auth.loginIdentifier
    )}?secret=${secret}&issuer=SonetoPac`;

    return jsonSuccess(
      {
        otpauthUrl,
        secret,
        recoveryCodes: plain,
      },
      200,
      requestId
    );
  } catch (err) {
    return jsonError(err, requestId);
  }
}
