import crypto from 'node:crypto';
import { z } from 'zod';
import { withTransaction } from '@/lib/db/transaction';
import { allocateProtocol } from '@/lib/protocol';
import { checkIdempotency, saveIdempotency } from '@/lib/idempotency';
import { AppError } from '@/lib/errors';
import { PACKAGE_ARRIVED_TEMPLATE } from '@/integrations/whatsapp/templates';
import { getEnv } from '@/lib/env';
import { normalizeText } from '@/lib/smart-labels/interpreter';
import {
  ApartmentEmployeeModel,
  ApartmentModel,
  AuditLogModel,
  MediaAssetModel,
  NotificationModel,
  OutboxEventModel,
  PackageEventModel,
  PackageModel,
  ResidentModel,
  SettingsModel,
  StorageLocationModel,
} from '@/modules/models';
import type { AuthContext } from '@/modules/auth/session';

export const createPackageSchema = z.object({
  apartmentId: z.string().min(1),
  residentId: z.string().optional(),
  recipientName: z.string().trim().min(2).max(120),
  photoIds: z.array(z.string().min(1)).min(1).max(5),
  carrier: z.string().trim().max(80).optional(),
  trackingCode: z.string().trim().max(100).optional(),
  packageType: z.string().trim().max(60).optional(),
  packageCondition: z.string().trim().max(120).optional(),
  storageLocationId: z.string().optional(),
  notes: z.string().trim().max(500).optional(),
});

interface ReceivePackageResponse {
  id: string;
  protocol: string;
  status: string;
  receivedAt: Date | string;
  qrToken: string;
  whatsappNotificationQueued?: boolean;
}

export async function receivePackage(
  auth: AuthContext,
  rawInput: unknown,
  idempotencyKey: string,
  requestId: string
) {
  const input = createPackageSchema.parse(rawInput);

  const idem = await checkIdempotency<ReceivePackageResponse>({
    condominiumId: auth.condominiumId,
    operation: 'CREATE_PACKAGE',
    actorId: auth.userId,
    key: idempotencyKey,
    payload: input,
  });
  if (idem.hit) {
    return { statusCode: idem.statusCode, data: idem.response };
  }

  const result = await withTransaction(async (session) => {
    const apartment = await ApartmentModel.findOne({
      _id: input.apartmentId,
      condominiumId: auth.condominiumId,
      status: 'ACTIVE',
    }).session(session);
    if (!apartment) {
      throw new AppError('NOT_FOUND', 'Apartamento não encontrado ou inativo.');
    }

    let resident = null;
    const residentScope = {
      condominiumId: auth.condominiumId,
      apartmentId: apartment._id,
      status: 'ACTIVE',
    };
    if (input.residentId) {
      resident = await ResidentModel.findOne({
        _id: input.residentId,
        ...residentScope,
      }).session(session);
      if (!resident) {
        throw new AppError('VALIDATION_ERROR', 'Morador não pertence a este apartamento ou está inativo.');
      }
    } else {
      const recipientName = normalizeText(input.recipientName);
      const residents = await ResidentModel.find(residentScope).session(session);
      const matches = residents.filter((candidate) => normalizeText(candidate.name) === recipientName);
      if (matches.length === 1) resident = matches[0];
    }

    const mediaAssets = await MediaAssetModel.find({
      _id: { $in: input.photoIds },
      condominiumId: auth.condominiumId,
      uploadedBy: auth.userId,
      purpose: 'PACKAGE_PHOTO',
      status: 'VERIFIED',
    }).session(session);

    if (mediaAssets.length !== input.photoIds.length) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Uma ou mais fotos não foram verificadas ou não pertencem a esta operação.'
      );
    }

    let storageLocationCodeSnapshot: string | undefined;
    if (input.storageLocationId) {
      const loc = await StorageLocationModel.findOne({
        _id: input.storageLocationId,
        condominiumId: auth.condominiumId,
        status: 'ACTIVE',
      }).session(session);
      if (!loc) {
        throw new AppError('NOT_FOUND', 'Localização física não encontrada.');
      }
      storageLocationCodeSnapshot = loc.code;
    }

    const protocol = await allocateProtocol(auth.condominiumId, 'PACKAGE', session);
    const qrToken = crypto.randomBytes(16).toString('base64url');
    const now = new Date();

    const [pkg] = await PackageModel.create(
      [
        {
          condominiumId: auth.condominiumId,
          protocol,
          apartmentId: apartment._id,
          residentId: resident?._id,
          recipientName: input.recipientName,
          apartmentSnapshot: {
            number: apartment.number,
            block: apartment.block ?? '',
          },
          photoIds: input.photoIds,
          carrier: input.carrier,
          trackingCode: input.trackingCode,
          packageType: input.packageType,
          packageCondition: input.packageCondition,
          storageLocationId: input.storageLocationId,
          storageLocationCodeSnapshot,
          notes: input.notes,
          status: 'AWAITING_PICKUP',
          receivedBy: auth.userId,
          receivedByNameSnapshot: auth.name,
          receivedAt: now,
          qrToken,
          version: 1,
        },
      ],
      { session }
    );

    await MediaAssetModel.updateMany(
      { _id: { $in: input.photoIds } },
      {
        $set: {
          status: 'LINKED',
          linkedResourceType: 'PACKAGE',
          linkedResourceId: pkg._id,
        },
        $unset: { expiresAt: 1 },
      },
      { session }
    );

    await PackageEventModel.create(
      [
        {
          condominiumId: auth.condominiumId,
          packageId: pkg._id,
          eventType: 'PACKAGE_RECEIVED',
          performedBy: auth.userId,
          source: 'USER',
          newState: { status: 'AWAITING_PICKUP', protocol },
          correlationId: requestId,
        },
      ],
      { session }
    );

    await AuditLogModel.create(
      [
        {
          condominiumId: auth.condominiumId,
          actorId: auth.userId,
          actorRole: auth.role,
          action: 'PACKAGE_RECEIVED',
          resourceType: 'PACKAGE',
          resourceId: String(pkg._id),
          changes: { protocol, apartmentId: String(apartment._id) },
          requestId,
        },
      ],
      { session }
    );

    // Check WhatsApp eligibility (never call external HTTP inside transaction)
    const settings = await SettingsModel.findOne({ condominiumId: auth.condominiumId }).session(
      session
    );
    let whatsappNotificationQueued = false;
    if (resident && settings?.whatsappNotificationsEnabled !== false) {
      const dedupeKey = `pkg_arrived:${String(pkg._id)}`;
      const employees = await ApartmentEmployeeModel.find({
        condominiumId: auth.condominiumId,
        apartmentId: apartment._id,
        status: 'ACTIVE',
        whatsappOptInAt: { $type: 'date' },
        phoneE164: { $type: 'string', $ne: '' },
        notificationResidentIds: resident._id,
      }).select('_id').session(session);
      const common = {
        condominiumId: auth.condominiumId,
        packageId: pkg._id,
        residentId: resident._id,
        purpose: 'PACKAGE_ARRIVED',
        templateName: getEnv().WHATSAPP_ARRIVAL_TEMPLATE_NAME,
        templateLanguage: PACKAGE_ARRIVED_TEMPLATE.language,
        status: 'PENDING',
      };
      const deliveries = employees.map((employee) => ({
        ...common,
        apartmentEmployeeId: employee._id,
        dedupeKey: `${dedupeKey}:employee:${String(employee._id)}`,
      }));
      if (resident.whatsappOptIn?.enabled && resident.phoneE164) {
        deliveries.unshift({ ...common, apartmentEmployeeId: undefined, dedupeKey });
      }

      if (deliveries.length) {
        const notifications = await NotificationModel.create(deliveries, { session, ordered: true });
        await OutboxEventModel.create(
          notifications.map((notification) => ({
            condominiumId: auth.condominiumId,
            eventType: 'SEND_WHATSAPP_NOTIFICATION',
            referenceId: notification._id,
            dedupeKey: `outbox:${notification.dedupeKey}`,
            status: 'PENDING',
            nextAttemptAt: now,
          })),
          { session, ordered: true }
        );
        whatsappNotificationQueued = true;
      }
    }

    const responseBody = {
      id: String(pkg._id),
      protocol: pkg.protocol,
      status: pkg.status,
      receivedAt: pkg.receivedAt,
      qrToken: pkg.qrToken,
      whatsappNotificationQueued,
    };

    await saveIdempotency(
      {
        condominiumId: auth.condominiumId,
        operation: 'CREATE_PACKAGE',
        actorId: auth.userId,
        key: idempotencyKey,
        fingerprint: idem.fingerprint,
        statusCode: 201,
        responseBody,
      },
      session
    );

    return responseBody;
  });

  return { statusCode: 201, data: result };
}
