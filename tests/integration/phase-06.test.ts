import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startTestMongo, clearTestMongo, stopTestMongo } from '@/tests/setup/mongo-replset';
import {
  ApartmentModel,
  CondominiumModel,
  MediaAssetModel,
  NotificationModel,
  OutboxEventModel,
  PackageEventModel,
  ResidentModel,
  UserModel,
} from '@/modules/models';
import { receivePackage } from '@/modules/packages/service';

describe('Phase 06 — Package Receiving & Media Linking', () => {
  beforeAll(async () => {
    await startTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  beforeEach(async () => {
    await clearTestMongo();
  });

  it('F06-T01/T05: receives package for opt-in resident, links media, creates notification+outbox, and replays idempotently', async () => {
    const condo = await CondominiumModel.create({ name: 'Condo 06' });
    const user = await UserModel.create({
      condominiumId: condo._id,
      name: 'Porteiro',
      loginIdentifier: 'porteiro06',
      passwordHash: 'hash',
      role: 'CONCIERGE',
    });
    const apt = await ApartmentModel.create({ condominiumId: condo._id, block: 'A', number: '101' });
    const resident = await ResidentModel.create({
      condominiumId: condo._id,
      apartmentId: apt._id,
      name: 'Ana',
      nameNormalized: 'ana',
      phoneE164: '+5585999990000',
      whatsappOptIn: { enabled: true },
    });
    const asset = await MediaAssetModel.create({
      condominiumId: condo._id,
      uploadedBy: user._id,
      purpose: 'PACKAGE_PHOTO',
      objectKey: 'condo06/photo1.jpg',
      mimeType: 'image/jpeg',
      status: 'VERIFIED',
    });

    const auth = {
      userId: String(user._id),
      condominiumId: String(condo._id),
      name: user.name,
      loginIdentifier: user.loginIdentifier,
      role: 'CONCIERGE' as const,
      mfaEnabled: false,
      mfaVerified: true,
      sessionId: 's1',
    };

    const payload = {
      apartmentId: String(apt._id),
      residentId: String(resident._id),
      recipientName: 'Ana',
      photoIds: [String(asset._id)],
    };

    const res1 = await receivePackage(auth, payload, 'idem-pkg-0001', 'req-1');
    expect(res1.statusCode).toBe(201);

    const res2 = await receivePackage(auth, payload, 'idem-pkg-0001', 'req-2');
    expect(res2.statusCode).toBe(201);
    expect((res2.data as { protocol: string }).protocol).toBe(
      (res1.data as { protocol: string }).protocol
    );

    expect(await NotificationModel.countDocuments({ condominiumId: condo._id })).toBe(1);
    expect(await OutboxEventModel.countDocuments({ condominiumId: condo._id })).toBe(1);
    expect(await PackageEventModel.countDocuments({ condominiumId: condo._id })).toBe(1);
  });

  it('F06-T02: allows ad-hoc recipient without creating WhatsApp notification', async () => {
    const condo = await CondominiumModel.create({ name: 'Condo Avulso' });
    const user = await UserModel.create({
      condominiumId: condo._id,
      name: 'Porteiro',
      loginIdentifier: 'porteiro_avulso',
      passwordHash: 'hash',
      role: 'CONCIERGE',
    });
    const apt = await ApartmentModel.create({ condominiumId: condo._id, block: 'B', number: '202' });
    const asset = await MediaAssetModel.create({
      condominiumId: condo._id,
      uploadedBy: user._id,
      purpose: 'PACKAGE_PHOTO',
      objectKey: 'condo06/photo2.jpg',
      mimeType: 'image/jpeg',
      status: 'VERIFIED',
    });

    const auth = {
      userId: String(user._id),
      condominiumId: String(condo._id),
      name: user.name,
      loginIdentifier: user.loginIdentifier,
      role: 'CONCIERGE' as const,
      mfaEnabled: false,
      mfaVerified: true,
      sessionId: 's2',
    };

    const res = await receivePackage(
      auth,
      {
        apartmentId: String(apt._id),
        recipientName: 'Visitante Avulso',
        photoIds: [String(asset._id)],
      },
      'idem-pkg-0002',
      'req-3'
    );
    expect(res.statusCode).toBe(201);
    expect(await NotificationModel.countDocuments({ condominiumId: condo._id })).toBe(0);
  });
});
