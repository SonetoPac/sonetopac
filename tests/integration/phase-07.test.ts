import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startTestMongo, clearTestMongo, stopTestMongo } from '@/tests/setup/mongo-replset';
import {
  ApartmentModel,
  CondominiumModel,
  MediaAssetModel,
  NotificationModel,
  ResidentModel,
  UserModel,
} from '@/modules/models';
import { getStorageAdapter } from '@/integrations/storage';
import { getWhatsAppSimulator } from '@/integrations/whatsapp';
import { receivePackage } from '@/modules/packages/service';
import { processOutboxBatch } from '@/modules/notifications/worker';

describe('Phase 07 — WhatsApp Outbox Worker & Simulator', () => {
  beforeAll(async () => {
    await startTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  beforeEach(async () => {
    await clearTestMongo();
    getWhatsAppSimulator().setNextOutcome(null);
  });

  async function setupEligiblePackage() {
    const condo = await CondominiumModel.create({ name: 'Condo WA' });
    const user = await UserModel.create({
      condominiumId: condo._id,
      name: 'Porteiro',
      loginIdentifier: 'porteiro_wa',
      passwordHash: 'hash',
      role: 'CONCIERGE',
    });
    const apt = await ApartmentModel.create({ condominiumId: condo._id, block: 'A', number: '101' });
    const resident = await ResidentModel.create({
      condominiumId: condo._id,
      apartmentId: apt._id,
      name: 'Carlos',
      nameNormalized: 'carlos',
      phoneE164: '+5585999998888',
      whatsappOptIn: { enabled: true },
    });
    const storage = getStorageAdapter();
    await storage.putObjectBuffer('wa/photo.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg');
    const asset = await MediaAssetModel.create({
      condominiumId: condo._id,
      uploadedBy: user._id,
      purpose: 'PACKAGE_PHOTO',
      objectKey: 'wa/photo.jpg',
      mimeType: 'image/jpeg',
      status: 'VERIFIED',
    });

    await receivePackage(
      {
        userId: String(user._id),
        condominiumId: String(condo._id),
        name: user.name,
        loginIdentifier: user.loginIdentifier,
        role: 'CONCIERGE',
        mfaEnabled: false,
        mfaVerified: true,
        sessionId: 's-wa',
      },
      {
        apartmentId: String(apt._id),
        residentId: String(resident._id),
        recipientName: 'Carlos',
        photoIds: [String(asset._id)],
      },
      `idem-wa-${Date.now()}-${Math.random()}`,
      'req-wa'
    );

    return { condo, resident };
  }

  it('F07-T01: processes outbox and marks notification ACCEPTED', async () => {
    const { condo } = await setupEligiblePackage();
    const res = await processOutboxBatch(10);
    expect(res.completed).toBe(1);
    const notif = await NotificationModel.findOne({ condominiumId: condo._id }).lean();
    expect(notif?.status).toBe('ACCEPTED');
    expect(notif?.templateName).toBe('pacote');
    expect(notif?.templateLanguage).toBe('pt_BR');
  });

  it('upgrades queued arrival notices even after the original photo is removed', async () => {
    const { condo } = await setupEligiblePackage();
    await NotificationModel.updateOne(
      { condominiumId: condo._id },
      { $set: { templateName: 'sonetopac_encomenda_recebida' } }
    );
    await MediaAssetModel.deleteMany({ condominiumId: condo._id });

    expect((await processOutboxBatch(10)).completed).toBe(1);
    const notif = await NotificationModel.findOne({ condominiumId: condo._id }).lean();
    expect(notif).toMatchObject({ status: 'ACCEPTED', templateName: 'pacote', templateLanguage: 'pt_BR' });
  });

  it('F07-T06: marks indeterminate timeout as UNKNOWN without blind retry', async () => {
    const { condo } = await setupEligiblePackage();
    getWhatsAppSimulator().setNextOutcome({ kind: 'INDETERMINATE', reason: 'Timeout' });
    await processOutboxBatch(10);
    const notif = await NotificationModel.findOne({ condominiumId: condo._id }).lean();
    expect(notif?.status).toBe('UNKNOWN');
  });

  it('F07-T14: skips dispatch if opt-in was revoked after queueing', async () => {
    const { condo, resident } = await setupEligiblePackage();
    await ResidentModel.updateOne(
      { _id: resident._id },
      { $set: { 'whatsappOptIn.enabled': false } }
    );
    const res = await processOutboxBatch(10);
    expect(res.skipped).toBe(1);
    const notif = await NotificationModel.findOne({ condominiumId: condo._id }).lean();
    expect(notif?.status).toBe('SKIPPED');
  });
});
