import { cookies } from 'next/headers';
import { AppError } from '@/lib/errors';
import { generateOpaqueToken, sha256Hex } from '@/lib/security/crypto';
import { SessionModel, UserModel } from '@/modules/models';
import { connectDB } from '@/lib/db/connection';
import type { Role } from '@/modules/packages/state-machine';

export const SESSION_COOKIE_NAME = 'sonetopac_session';
const SESSION_TTL_HOURS = 12;
const INACTIVITY_TIMEOUT_MINUTES = 60;

export interface AuthContext {
  userId: string;
  condominiumId: string;
  name: string;
  loginIdentifier: string;
  role: Role;
  mfaEnabled: boolean;
  mfaVerified: boolean;
  sessionId: string;
}

export async function createSession(params: {
  userId: string;
  condominiumId: string;
  sessionVersion: number;
  mfaVerified: boolean;
}): Promise<{ token: string; expiresAt: Date }> {
  const token = generateOpaqueToken(32);
  const tokenHash = sha256Hex(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 3600_000);

  await SessionModel.create({
    userId: params.userId,
    condominiumId: params.condominiumId,
    tokenHash,
    sessionVersion: params.sessionVersion,
    mfaVerified: params.mfaVerified,
    lastActivityAt: new Date(),
    expiresAt,
  });

  return { token, expiresAt };
}

export async function validateSessionToken(token: string): Promise<AuthContext> {
  const tokenHash = sha256Hex(token);
  const session = await SessionModel.findOne({ tokenHash });
  if (!session || session.revokedAt || session.expiresAt <= new Date()) {
    throw new AppError('UNAUTHORIZED', 'Sessão inválida ou expirada.');
  }

  const inactivityCutoff = new Date(Date.now() - INACTIVITY_TIMEOUT_MINUTES * 60_000);
  if (session.lastActivityAt < inactivityCutoff) {
    session.revokedAt = new Date();
    await session.save();
    throw new AppError('UNAUTHORIZED', 'Sessão expirada por inatividade.');
  }

  const user = await UserModel.findById(session.userId).lean();
  if (!user || user.status !== 'ACTIVE' || user.sessionVersion !== session.sessionVersion) {
    throw new AppError('UNAUTHORIZED', 'Usuário inativo ou sessão revogada.');
  }

  session.lastActivityAt = new Date();
  await session.save();

  return {
    userId: String(user._id),
    condominiumId: String(user.condominiumId),
    name: user.name,
    loginIdentifier: user.loginIdentifier,
    role: user.role as Role,
    mfaEnabled: Boolean(user.mfaEnabled),
    mfaVerified: Boolean(session.mfaVerified),
    sessionId: String(session._id),
  };
}

export async function revokeSessionByToken(token: string): Promise<void> {
  const tokenHash = sha256Hex(token);
  await SessionModel.updateOne({ tokenHash }, { $set: { revokedAt: new Date() } });
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await UserModel.updateOne({ _id: userId }, { $inc: { sessionVersion: 1 } });
  await SessionModel.updateMany(
    { userId, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date() } }
  );
}

export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE_NAME);
}

export async function requireAuth(): Promise<AuthContext> {
  await connectDB();
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    throw new AppError('UNAUTHORIZED', 'Autenticação necessária.');
  }
  return validateSessionToken(token);
}

export async function requireAdmin(): Promise<AuthContext> {
  const auth = await requireAuth();
  if (auth.role !== 'ADMIN') {
    throw new AppError('FORBIDDEN', 'Acesso restrito a administradores.');
  }
  if (auth.mfaEnabled && !auth.mfaVerified) {
    throw new AppError('MFA_REQUIRED', 'Verificação em duas etapas (MFA) obrigatória.');
  }
  return auth;
}
