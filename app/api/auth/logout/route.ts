import { cookies } from 'next/headers';
import { connectDB } from '@/lib/db/connection';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import {
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  revokeSessionByToken,
} from '@/modules/auth/session';

export async function POST() {
  const requestId = createCorrelationId();
  try {
    await connectDB();
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE_NAME)?.value;
    if (token) {
      await revokeSessionByToken(token);
    }
    await clearSessionCookie();
    return jsonSuccess({ loggedOut: true }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
