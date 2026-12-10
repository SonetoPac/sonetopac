import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/db/connection';
import { getEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { hmacSha256Hex, timingSafeEqualStrings } from '@/lib/security/crypto';
import { NotificationModel, WebhookEventModel } from '@/modules/models';

const STATUS_RANK: Record<string, number> = {
  PENDING: 0,
  PROCESSING: 1,
  ACCEPTED: 2,
  SENT: 3,
  DELIVERED: 4,
  READ: 5,
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const env = getEnv();
  if (
    mode === 'subscribe' &&
    token &&
    env.WHATSAPP_WEBHOOK_VERIFY_TOKEN &&
    timingSafeEqualStrings(token, env.WHATSAPP_WEBHOOK_VERIFY_TOKEN)
  ) {
    return new NextResponse(challenge ?? '', { status: 200 });
  }
  return new NextResponse('Forbidden', { status: 403 });
}

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    const rawBody = await request.text();
    if (rawBody.length > 256 * 1024) {
      throw new AppError('BAD_REQUEST', 'Payload de webhook excede o limite.');
    }

    const env = getEnv();
    const signature = request.headers.get('x-hub-signature-256') ?? '';
    if (!env.WHATSAPP_APP_SECRET) {
      throw new AppError('SERVICE_UNAVAILABLE', 'WHATSAPP_APP_SECRET não configurado.');
    }
    const expected = `sha256=${hmacSha256Hex(rawBody, env.WHATSAPP_APP_SECRET)}`;
    if (!signature || !timingSafeEqualStrings(signature, expected)) {
      throw new AppError('UNAUTHORIZED', 'Assinatura de webhook inválida.');
    }

    await connectDB();
    const payload = JSON.parse(rawBody) as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            statuses?: Array<{
              id?: string;
              status?: string;
              timestamp?: string;
              errors?: Array<{ code?: number }>;
            }>;
          };
        }>;
      }>;
    };

    let processed = 0;
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        for (const st of change.value?.statuses ?? []) {
          if (!st.id || !st.status) continue;
          const mappedStatus = st.status.toUpperCase();
          const providerErrorCode = st.errors?.find(({ code }) => Number.isSafeInteger(code))?.code;
          const dedupeKey = `${st.id}:${mappedStatus}:${st.timestamp ?? ''}`;

          try {
            await WebhookEventModel.create({
              provider: 'whatsapp',
              dedupeKey,
              providerMessageId: st.id,
              statusValue: mappedStatus,
              providerErrorCode,
            });
          } catch (error) {
            // Duplicate webhook event — ignore idempotently
            if (!(error && typeof error === 'object' && 'code' in error && error.code === 11000)) {
              throw error;
            }
            continue;
          }

          const notification = await NotificationModel.findOne({ providerMessageId: st.id });
          if (notification) {
            const currentRank = STATUS_RANK[notification.status] ?? -1;
            const nextRank = STATUS_RANK[mappedStatus] ?? -1;
            if (nextRank > currentRank) {
              notification.status = mappedStatus as typeof notification.status;
              await notification.save();
            } else if (mappedStatus === 'FAILED' && currentRank < STATUS_RANK.DELIVERED) {
              notification.status = 'FAILED';
              notification.lastErrorCode =
                providerErrorCode === undefined ? undefined : `META_${providerErrorCode}`;
              notification.lastErrorMessage =
                providerErrorCode === undefined
                  ? 'O WhatsApp informou falha na entrega.'
                  : `O WhatsApp informou falha na entrega (Meta ${providerErrorCode}).`;
              await notification.save();
            }
          }
          processed += 1;
        }
      }
    }

    return jsonSuccess({ processed }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
