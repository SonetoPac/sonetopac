import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { after } from 'next/server';
import { send } from '@vercel/queue';
import { POST as registerPackage } from '@/app/api/packages/route';
import { requireAuth } from '@/modules/auth/session';
import { resetEnvCache } from '@/lib/env';
import { startTestMongo, clearTestMongo, stopTestMongo } from '@/tests/setup/mongo-replset';
import {
  ApartmentEmployeeModel,
  ApartmentModel,
  CondominiumModel,
  MediaAssetModel,
  NotificationModel,
  OutboxEventModel,
  PackageModel,
  ResidentModel,
  UserModel,
} from '@/modules/models';
import { getStorageAdapter } from '@/integrations/storage';
import { getWhatsAppSimulator } from '@/integrations/whatsapp';
import { receivePackage } from '@/modules/packages/service';
import { processOutboxBatch } from '@/modules/notifications/worker';
import { saveApartmentEmployee } from '@/modules/apartment-employees/service';
import {
  ArrivalPendingError,
  processQueuedPackageArrival,
} from '@/integrations/queue/whatsapp-arrival';

vi.mock('next/server', async (importOriginal) => ({
  ...await importOriginal<typeof import('next/server')>(),
  after: vi.fn(),
}));
vi.mock('@vercel/queue', () => ({ send: vi.fn() }));
vi.mock('@/modules/auth/session', () => ({ requireAuth: vi.fn() }));
vi.mock('@/lib/db/connection', () => ({ connectDB: vi.fn() }));

describe('Phase 07 — WhatsApp Outbox Worker & Simulator', () => {
  beforeAll(async () => {
    await startTestMongo();
  });

  afterAll(async () => {
    await stopTestMongo();
  });

  beforeEach(async () => {
    await clearTestMongo();
    vi.clearAllMocks();
    getWhatsAppSimulator().setNextOutcome(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    resetEnvCache();
  });

  async function setupRecipient() {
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

    return {
      condo,
      resident,
      apt,
      auth: {
        userId: String(user._id),
        condominiumId: String(condo._id),
        name: user.name,
        loginIdentifier: user.loginIdentifier,
        role: 'CONCIERGE' as const,
        mfaEnabled: false,
        mfaVerified: true,
        sessionId: 's-wa',
      },
      payload: {
        apartmentId: String(apt._id),
        residentId: String(resident._id),
        recipientName: 'Carlos',
        photoIds: [String(asset._id)],
      },
    };
  }

  async function setupEligiblePackage() {
    const data = await setupRecipient();
    const received = await receivePackage(
      data.auth,
      data.payload,
      `idem-wa-${Date.now()}-${Math.random()}`,
      'req-wa'
    );

    return { ...data, packageId: received.data.id };
  }

  it('queues a registered resident after HTTP receipt and sends their named Meta template once', async () => {
    const { auth, payload, resident, apt, condo } = await setupRecipient();
    const otherApartment = await ApartmentModel.create({ condominiumId: condo._id, number: '102' });
    await ResidentModel.create({
      condominiumId: condo._id,
      apartmentId: otherApartment._id,
      name: resident.name,
      nameNormalized: 'carlos',
      phoneE164: '+5585999998887',
      whatsappOptIn: { enabled: true },
    });
    vi.mocked(requireAuth).mockResolvedValue(auth);
    vi.stubEnv('VERCEL_ENV', 'production');
    vi.stubEnv('WHATSAPP_ADAPTER', 'cloud_api');
    vi.stubEnv('WHATSAPP_ENABLED', 'true');
    vi.stubEnv('WHATSAPP_ACCESS_TOKEN', 'test-token');
    vi.stubEnv('WHATSAPP_PHONE_NUMBER_ID', '123456');
    vi.stubEnv('WHATSAPP_PACKAGE_HEADER_IMAGE_URL', '');
    resetEnvCache();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({ messages: [{ id: 'wamid.queued' }] })
    );
    const makeRequest = () => new Request('http://localhost/api/packages', {
      method: 'POST',
      headers: { 'Idempotency-Key': 'receiving-whatsapp-01' },
      body: JSON.stringify({ ...payload, residentId: undefined, recipientName: 'Cárlos' }),
    });

    const response = await registerPackage(makeRequest());
    const { data } = await response.json();
    expect(response.status).toBe(201);
    expect(data.whatsappNotificationQueued).toBe(true);
    expect(await PackageModel.findById(data.id).lean()).toMatchObject({
      residentId: resident._id,
      apartmentId: apt._id,
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledOnce();
    const scheduledDispatch = vi.mocked(after).mock.calls[0][0];
    if (typeof scheduledDispatch !== 'function') throw new Error('Expected a deferred dispatch');
    await scheduledDispatch();
    expect(send).toHaveBeenCalledWith(
      'whatsapp-package-arrival', { packageId: data.id }, { idempotencyKey: `outbox:pkg_arrived:${data.id}` }
    );

    expect((await registerPackage(makeRequest())).status).toBe(201);
    const duplicateCallbacks = await Promise.allSettled([
      processQueuedPackageArrival({ packageId: data.id }),
      processQueuedPackageArrival({ packageId: data.id }),
    ]);
    expect(duplicateCallbacks.some(({ status }) => status === 'fulfilled')).toBe(true);
    for (const callback of duplicateCallbacks) {
      if (callback.status === 'rejected') expect(callback.reason).toBeInstanceOf(ArrivalPendingError);
    }
    await processQueuedPackageArrival({ packageId: data.id });
    await OutboxEventModel.updateOne(
      { dedupeKey: `outbox:pkg_arrived:${data.id}` },
      { $set: { status: 'PROCESSING', leaseUntil: new Date(0) } }
    );
    await processQueuedPackageArrival({ packageId: data.id });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
      to: '5585999998888',
      template: {
        name: 'pacote',
        language: { code: 'pt_BR' },
        components: [{
          type: 'body',
          parameters: [
            { type: 'text', parameter_name: 'nome', text: 'Carlos' },
            { type: 'text', parameter_name: 'codigo', text: data.protocol },
          ],
        }],
      },
    });
    expect(await NotificationModel.countDocuments({ packageId: data.id, status: 'ACCEPTED' })).toBe(1);
  });

  it('keeps ambiguous names unlinked and never schedules a WhatsApp notice', async () => {
    const { auth, payload, resident, apt, condo } = await setupRecipient();
    await ResidentModel.create({
      condominiumId: condo._id,
      apartmentId: apt._id,
      name: resident.name,
      nameNormalized: 'carlos',
      phoneE164: '+5585999998887',
      whatsappOptIn: { enabled: false },
    });
    vi.mocked(requireAuth).mockResolvedValue(auth);
    const response = await registerPackage(new Request('http://localhost/api/packages', {
      method: 'POST',
      headers: { 'Idempotency-Key': 'receiving-ambiguous-01' },
      body: JSON.stringify({ ...payload, residentId: undefined }),
    }));

    expect(response.status).toBe(201);
    expect((await response.json()).data.whatsappNotificationQueued).toBe(false);
    expect(after).not.toHaveBeenCalled();
    expect(await NotificationModel.countDocuments({ condominiumId: condo._id })).toBe(0);
  });

  it('notifies only employees subscribed to the linked resident in the same apartment', async () => {
    const { auth, payload, resident, apt, condo } = await setupRecipient();
    const admin = { ...auth, role: 'ADMIN' as const };
    await ResidentModel.updateOne({ _id: resident._id }, { $set: { 'whatsappOptIn.enabled': false } });
    const neighborApartment = await ApartmentModel.create({ condominiumId: condo._id, number: '102' });
    const secondResident = await ResidentModel.create({
      condominiumId: condo._id, apartmentId: apt._id, name: 'João', nameNormalized: 'joão',
    });
    const registration = {
      apartmentId: String(apt._id), name: 'Empregada Teste',
      phoneE164: '+5585999998885', whatsappOptIn: true,
      notificationResidentIds: [String(resident._id), String(secondResident._id)],
    };
    await expect(saveApartmentEmployee(admin, {
      ...registration, apartmentId: String(neighborApartment._id),
    }, 'employee-other-apartment')).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    const employee = await saveApartmentEmployee(admin, registration, 'employee-eligible');
    const revoked = await saveApartmentEmployee(admin, {
      ...registration, name: 'Empregado Revogado', phoneE164: '+5585999998884',
    }, 'employee-revoked');
    await saveApartmentEmployee(admin, {
      ...registration, name: 'Empregado de João', phoneE164: '+5585999998883',
      notificationResidentIds: [String(secondResident._id)],
    }, 'employee-not-subscribed');

    const receipt = await receivePackage(auth, payload, 'employee-notice', 'req-employee-notice');
    expect(receipt.data.whatsappNotificationQueued).toBe(true);
    expect(await NotificationModel.countDocuments({ packageId: receipt.data.id })).toBe(2);
    await ApartmentEmployeeModel.updateOne({ _id: revoked._id }, { $unset: { whatsappOptInAt: 1 } });
    const sendArrival = vi.spyOn(getWhatsAppSimulator(), 'sendPackageArrived');
    await processQueuedPackageArrival({ packageId: receipt.data.id });
    await processQueuedPackageArrival({ packageId: receipt.data.id });

    expect(sendArrival).toHaveBeenCalledOnce();
    expect(sendArrival).toHaveBeenCalledWith({
      toPhoneE164: registration.phoneE164, recipientName: resident.name, protocol: receipt.data.protocol,
      pickupToken: expect.stringMatching(/^[a-f0-9]{24}\.[A-Za-z0-9_-]{43}$/),
    });
    expect(await NotificationModel.findOne({ apartmentEmployeeId: employee._id }).lean()).toMatchObject({
      status: 'ACCEPTED', residentId: resident._id,
    });
    expect(await NotificationModel.findOne({ apartmentEmployeeId: revoked._id }).lean()).toMatchObject({
      status: 'SKIPPED',
    });
  });

  it('retries a temporary error through the queue using the stored backoff', async () => {
    const { packageId } = await setupEligiblePackage();
    getWhatsAppSimulator().setNextOutcome({
      kind: 'RETRYABLE_ERROR',
      code: 'MSG_HTTP_429',
      message: 'Rate limited',
      retryAfterSeconds: 30,
    });
    await expect(processQueuedPackageArrival({ packageId })).rejects.toBeInstanceOf(ArrivalPendingError);
    const dedupeKey = `outbox:pkg_arrived:${packageId}`;
    expect(await OutboxEventModel.findOne({ dedupeKey }).lean()).toMatchObject({ status: 'PENDING', attempts: 1 });
    await OutboxEventModel.updateOne({ dedupeKey }, { $set: { nextAttemptAt: new Date(0) } });
    await processQueuedPackageArrival({ packageId });
    expect(await OutboxEventModel.findOne({ dedupeKey }).lean()).toMatchObject({ status: 'COMPLETED', attempts: 2 });
  });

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
