import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin } from '@/modules/auth/session';
import { ApartmentModel, AuditLogModel, ResidentModel } from '@/modules/models';

const rowSchema = z.object({
  block: z.string().trim().max(20).optional().default(''),
  number: z.string().trim().min(1).max(20),
  name: z.string().trim().min(2).max(120),
  phoneE164: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/)
    .optional()
    .or(z.literal('')),
  whatsappOptIn: z.boolean().optional().default(false),
});

const importSchema = z.object({
  mode: z.enum(['preview', 'commit']),
  rows: z.array(z.record(z.string(), z.unknown())).max(500),
});

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAdmin();
    const body = importSchema.parse(await request.json());

    const validRows: Array<z.infer<typeof rowSchema>> = [];
    const errors: Array<{ row: number; message: string }> = [];

    body.rows.forEach((raw, idx) => {
      const parsed = rowSchema.safeParse(raw);
      if (!parsed.success) {
        errors.push({
          row: idx + 1,
          message: parsed.error.issues.map((i) => i.message).join('; '),
        });
      } else {
        validRows.push(parsed.data);
      }
    });

    if (body.mode === 'preview') {
      return jsonSuccess(
        {
          mode: 'preview',
          total: body.rows.length,
          validCount: validRows.length,
          errorCount: errors.length,
          errors,
        },
        200,
        requestId
      );
    }

    let createdCount = 0;
    for (const row of validRows) {
      const block = row.block.toUpperCase();
      const number = row.number.toUpperCase();
      const apt = await ApartmentModel.findOneAndUpdate(
        { condominiumId: auth.condominiumId, block, number },
        { $setOnInsert: { condominiumId: auth.condominiumId, block, number, status: 'ACTIVE' } },
        { upsert: true, returnDocument: 'after' }
      );

      await ResidentModel.create({
        condominiumId: auth.condominiumId,
        apartmentId: apt._id,
        name: row.name,
        nameNormalized: row.name.toLowerCase(),
        phoneE164: row.phoneE164 || undefined,
        type: 'OWNER',
        status: 'ACTIVE',
        whatsappOptIn: {
          enabled: Boolean(row.whatsappOptIn && row.phoneE164),
          grantedAt: row.whatsappOptIn && row.phoneE164 ? new Date() : undefined,
          origin: 'BULK_IMPORT',
          termVersion: 'v1',
        },
      });
      createdCount += 1;
    }

    await AuditLogModel.create({
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'RESIDENTS_IMPORTED',
      resourceType: 'RESIDENT',
      changes: { createdCount, errorCount: errors.length },
      requestId,
    });

    return jsonSuccess({ mode: 'commit', createdCount, errors }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
