import { z } from 'zod';
import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { requireAdmin, requireAuth } from '@/modules/auth/session';
import { ApartmentModel, AuditLogModel, ResidentModel } from '@/modules/models';
import { AppError } from '@/lib/errors';

const E164_REGEX = /^\+[1-9]\d{7,14}$/;

const createSchema = z.object({
  apartmentId: z.string().min(1),
  name: z.string().trim().min(2).max(120),
  phoneE164: z
    .string()
    .trim()
    .regex(E164_REGEX, 'Telefone deve estar no formato E.164 (ex: +5585999999999)')
    .optional()
    .or(z.literal('')),
  email: z.string().trim().email().optional().or(z.literal('')),
  type: z.enum(['OWNER', 'TENANT', 'DEPENDENT', 'OTHER']).default('OWNER'),
  whatsappOptIn: z
    .object({
      enabled: z.boolean(),
      origin: z.string().trim().max(80).optional(),
      termVersion: z.string().trim().max(20).optional(),
    })
    .optional(),
});

export async function GET(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAuth();
    const { searchParams } = new URL(request.url);
    const apartmentId = searchParams.get('apartmentId');
    const search = searchParams.get('search')?.trim().toLowerCase() ?? '';
    const page = z.coerce.number().int().min(1).max(10_000).parse(searchParams.get('page') ?? 1);

    const query: Record<string, unknown> = {
      condominiumId: auth.condominiumId,
      status: 'ACTIVE',
    };
    if (apartmentId) query.apartmentId = apartmentId;
    if (search) {
      query.nameNormalized = {
        $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        $options: 'i',
      };
    }

    const match = ResidentModel.find(query).sort({ name: 1, _id: 1 });
    if (!apartmentId) match.skip((page - 1) * 100).limit(101);
    const docs = await match.lean();

    // CONCIERGE receives minimal DTO without full contact details
    const items = (apartmentId ? docs : docs.slice(0, 100)).map((d) =>
      auth.role === 'ADMIN'
        ? d
        : {
            _id: d._id,
            apartmentId: d.apartmentId,
            name: d.name,
            type: d.type,
            whatsappOptInEnabled: Boolean(d.whatsappOptIn?.enabled),
          }
    );

    return jsonSuccess({ items, hasMore: !apartmentId && docs.length > 100 }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = createCorrelationId();
  try {
    const auth = await requireAdmin();
    const body = createSchema.parse(await request.json());

    const apt = await ApartmentModel.findOne({
      _id: body.apartmentId,
      condominiumId: auth.condominiumId,
    }).lean();
    if (!apt) {
      throw new AppError('NOT_FOUND', 'Apartamento não encontrado.');
    }

    const optInEnabled = Boolean(body.whatsappOptIn?.enabled && body.phoneE164);

    const created = await ResidentModel.create({
      condominiumId: auth.condominiumId,
      apartmentId: body.apartmentId,
      name: body.name,
      nameNormalized: body.name.toLowerCase(),
      phoneE164: body.phoneE164 || undefined,
      email: body.email || undefined,
      type: body.type,
      status: 'ACTIVE',
      whatsappOptIn: {
        enabled: optInEnabled,
        grantedAt: optInEnabled ? new Date() : undefined,
        origin: body.whatsappOptIn?.origin ?? 'ADMIN_UI',
        termVersion: body.whatsappOptIn?.termVersion ?? 'v1',
      },
    });

    await AuditLogModel.create({
      condominiumId: auth.condominiumId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'RESIDENT_CREATED',
      resourceType: 'RESIDENT',
      resourceId: String(created._id),
      changes: { apartmentId: body.apartmentId, optInEnabled },
      requestId,
    });

    return jsonSuccess(created, 201, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
