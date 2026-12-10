import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { after } from 'next/server';
import { send } from '@vercel/queue';
import { Types } from 'mongoose';
import { POST as registerPackage } from '@/app/api/packages/route';
import { GET as getPackages } from '@/app/api/packages/route';
import { GET as getSummary } from '@/app/api/portaria/summary/route';
import { POST as completeUpload } from '@/app/api/uploads/complete/route';
import { GET as readMedia } from '@/app/api/media/[id]/route';
import { GET as runReminders } from '@/app/api/internal/cron/reminders/route';
import { GET as cleanMedia } from '@/app/api/internal/cron/cleanup-media/route';
import { requireAuth } from '@/modules/auth/session';
import { getEnv, resetEnvCache } from '@/lib/env';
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
  SettingsModel,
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

  it('serves photo previews and preserves the full image and legacy fallback', async () => {
    const { auth, payload } = await setupRecipient();
    vi.mocked(requireAuth).mockResolvedValue(auth);
    const id = payload.photoIds[0];
    const storage = getStorageAdapter();
    const original = Buffer.concat([Buffer.from([255, 216, 255]), Buffer.alloc(2048, 42)]);
    const preview = original.subarray(0, 32);
    await storage.putObjectBuffer('wa/photo.jpg', original, 'image/jpeg');
    const params = { params: Promise.resolve({ id }) };
    const previewRequest = new Request('http://localhost/api/media/photo?size=preview');
    expect(Buffer.from(await (await readMedia(previewRequest, params)).arrayBuffer())).toEqual(original);

    const complete = await completeUpload(new Request('http://localhost/api/uploads/complete', {
      method: 'POST',
      body: JSON.stringify({ assetId: id, previewJpeg: preview.toString('base64') }),
    }));
    expect(complete.status).toBe(200);

    const response = await readMedia(previewRequest, params);
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(Buffer.from(await response.arrayBuffer())).toEqual(preview);
    const full = await readMedia(new Request('http://localhost/api/media/photo'), params);
    expect(Buffer.from(await full.arrayBuffer())).toEqual(original);
    vi.mocked(requireAuth).mockResolvedValue({ ...auth, condominiumId: String(auth.userId) });
    expect((await readMedia(previewRequest, params)).status).toBe(404);
  });

  it('projects the concierge list and returns the same pending count as the full summary', async () => {
    const { auth, packageId } = await setupEligiblePackage();
    vi.mocked(requireAuth).mockResolvedValue(auth);
    const full = (await (await getPackages(new Request('http://localhost/api/packages'))).json()).data.items;
    const compact = (await (await getPackages(new Request('http://localhost/api/packages?view=concierge'))).json()).data.items;
    expect(compact).toMatchObject([{ _id: packageId, photoIds: full[0].photoIds }]);
    expect(compact[0]).not.toHaveProperty('condominiumId');
    expect(JSON.stringify(compact).length).toBeLessThan(JSON.stringify(full).length);
    const preview = Buffer.from([255, 216, 255, 0]);
    await MediaAssetModel.updateOne({ _id: full[0].photoIds[0], status: 'LINKED' }, { $set: { previewJpeg: preview } });
    const withPreviews = (await (await getPackages(
      new Request('http://localhost/api/packages?view=concierge&previews=1')
    )).json()).data.items;
    expect(withPreviews[0].previewJpeg).toBe(preview.toString('base64'));
    const summary = (await (await getSummary(new Request('http://localhost/api/portaria/summary'))).json()).data;
    const pending = (await (await getSummary(new Request('http://localhost/api/portaria/summary?view=pending'))).json()).data;
    expect(pending).toEqual({ awaitingPickup: summary.awaitingPickup });
  });

  it('uses the package index for a notification history in a populated condominium', async () => {
    const { condo, resident, packageId } = await setupEligiblePackage();
    await NotificationModel.insertMany(Array.from({ length: 300 }, (_, index) => ({
      condominiumId: condo._id, residentId: resident._id, packageId: new Types.ObjectId(),
      dedupeKey: `benchmark-${index}`, templateName: 'example',
    })));
    const query = { condominiumId: condo._id, packageId: new Types.ObjectId(packageId) };
    const sort = { createdAt: 1 as const, _id: 1 as const };
    const baseline = await NotificationModel.collection.find(query).sort(sort)
      .hint('condominiumId_1_dedupeKey_1').explain('executionStats');
    const optimized = await NotificationModel.collection.find(query).sort(sort).explain('executionStats');
    expect(baseline.executionStats.totalDocsExamined).toBe(301);
    expect(optimized.executionStats.totalDocsExamined).toBe(1);
    expect(optimized.executionStats.nReturned).toBe(1);
  });

  it('retries reminder scheduling and expired media cleanup safely', async () => {
    const { auth, condo, packageId } = await setupEligiblePackage();
    await SettingsModel.create({
      condominiumId: condo._id, condominiumName: condo.name, whatsappNotificationsEnabled: true, reminderIntervalsDays: [1],
    });
    await PackageModel.updateOne({ _id: packageId }, { $set: { receivedAt: new Date(Date.now() - 2 * 86_400_000) } });
    const cronRequest = new Request('http://localhost/api/internal/cron', {
      headers: { authorization: `Bearer ${getEnv().CRON_SECRET}` },
    });
    const [first, overlapping] = await Promise.all([runReminders(cronRequest), runReminders(cronRequest)]);
    expect(first.status).toBe(200);
    expect(overlapping.status).toBe(200);
    expect(await NotificationModel.countDocuments({ purpose: 'PICKUP_REMINDER' })).toBe(1);
    expect(await OutboxEventModel.countDocuments({ eventType: 'SEND_PICKUP_REMINDER' })).toBe(1);
    const reminder = await NotificationModel.findOne({ purpose: 'PICKUP_REMINDER' });
    await OutboxEventModel.deleteOne({ referenceId: reminder._id });
    expect((await (await runReminders(cronRequest)).json()).data).toEqual({ queued: 1 });
    const residentQueries = vi.spyOn(ResidentModel, 'find');
    expect((await (await runReminders(cronRequest)).json()).data).toEqual({ queued: 0 });
    expect(residentQueries).not.toHaveBeenCalled();

    const storage = getStorageAdapter();
    await storage.putObjectBuffer('expired-photo.jpg', Buffer.alloc(32), 'image/jpeg');
    const expired = await MediaAssetModel.create({
      condominiumId: condo._id, uploadedBy: auth.userId, purpose: 'PACKAGE_PHOTO', objectKey: 'expired-photo.jpg',
      mimeType: 'image/jpeg', expiresAt: new Date(0), status: 'VERIFIED', previewJpeg: Buffer.alloc(16),
    });
    const deleteObject = vi.spyOn(storage, 'deleteObject').mockRejectedValueOnce(new Error('Storage temporarily unavailable'));
    expect((await cleanMedia(cronRequest)).status).toBe(500);
    expect(await MediaAssetModel.findById(expired._id)).toMatchObject({ status: 'EXPIRED' });
    expect((await (await cleanMedia(cronRequest)).json()).data).toEqual({ cleaned: 1 });
    expect((await (await cleanMedia(cronRequest)).json()).data).toEqual({ cleaned: 0 });
    expect(await storage.exists('wa/photo.jpg')).toBe(true);
    expect(await storage.exists('expired-photo.jpg')).toBe(false);
    expect(deleteObject).toHaveBeenCalledTimes(2);
  });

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
