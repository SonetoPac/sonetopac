import mongoose, { Schema, type Model } from 'mongoose';

// 1. Condominiums
const CondominiumSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    timezone: { type: String, required: true, default: 'America/Fortaleza' },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
  },
  { timestamps: true, collection: 'condominiums' }
);

// 2. Users
const UserSchema = new Schema(
  {
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true, index: true },
    name: { type: String, required: true, trim: true },
    loginIdentifier: { type: String, required: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true },
    mustChangePassword: { type: Boolean, default: false },
    role: { type: String, enum: ['ADMIN', 'CONCIERGE'], required: true },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
    sessionVersion: { type: Number, default: 1 },
    mfaEnabled: { type: Boolean, default: false },
    mfaSecretEncrypted: { type: String },
    mfaRecoveryCodeHashes: [{ type: String }],
    mfaLastUsedCounter: { type: Number },
    passwordResetTokenHash: { type: String },
    passwordResetExpiresAt: { type: Date },
  },
  { timestamps: true, collection: 'users' }
);
UserSchema.index({ loginIdentifier: 1 }, { unique: true });
UserSchema.index({ condominiumId: 1, role: 1, status: 1 });

// 3. Sessions
const SessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true },
    tokenHash: { type: String, required: true },
    sessionVersion: { type: Number, required: true },
    mfaVerified: { type: Boolean, default: false },
    revokedAt: { type: Date },
    lastActivityAt: { type: Date, default: () => new Date() },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, collection: 'sessions' }
);
SessionSchema.index({ tokenHash: 1 }, { unique: true });
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// 4. Apartments
const ApartmentSchema = new Schema(
  {
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true },
    block: { type: String, default: '', trim: true, uppercase: true },
    number: { type: String, required: true, trim: true, uppercase: true },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
  },
  { timestamps: true, collection: 'apartments' }
);
ApartmentSchema.index({ condominiumId: 1, block: 1, number: 1 }, { unique: true });

// 5. Residents
const ResidentSchema = new Schema(
  {
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true },
    apartmentId: { type: Schema.Types.ObjectId, ref: 'Apartment', required: true },
    name: { type: String, required: true, trim: true },
    nameNormalized: { type: String, required: true, trim: true, lowercase: true },
    phoneE164: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    type: { type: String, enum: ['OWNER', 'TENANT', 'DEPENDENT', 'OTHER'], default: 'OWNER' },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
    whatsappOptIn: {
      enabled: { type: Boolean, default: false },
      grantedAt: { type: Date },
      revokedAt: { type: Date },
      origin: { type: String },
      termVersion: { type: String },
    },
  },
  { timestamps: true, collection: 'residents' }
);
ResidentSchema.index({ condominiumId: 1, apartmentId: 1, status: 1 });
ResidentSchema.index({ condominiumId: 1, nameNormalized: 1 });

const ApartmentEmployeeSchema = new Schema(
  {
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true },
    apartmentId: { type: Schema.Types.ObjectId, ref: 'Apartment', required: true },
    name: { type: String, required: true, trim: true },
    phoneE164: { type: String, trim: true },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
    whatsappOptInAt: Date,
    notificationResidentIds: [{ type: Schema.Types.ObjectId, ref: 'Resident' }],
  },
  { timestamps: true, collection: 'apartment_employees' }
);
ApartmentEmployeeSchema.index({ condominiumId: 1, apartmentId: 1, status: 1 });

// 6. Storage Locations
const StorageLocationSchema = new Schema(
  {
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true },
    code: { type: String, required: true, trim: true, uppercase: true },
    description: { type: String, trim: true },
    status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE' },
  },
  { timestamps: true, collection: 'storage_locations' }
);
StorageLocationSchema.index({ condominiumId: 1, code: 1 }, { unique: true });

// 7. Media Assets
const MediaAssetSchema = new Schema(
  {
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    purpose: { type: String, enum: ['PACKAGE_PHOTO', 'PICKUP_SIGNATURE'], required: true },
    objectKey: { type: String, required: true },
    mimeType: { type: String, required: true },
    bytes: { type: Number, default: 0 },
    sha256: { type: String },
    previewJpeg: { type: Buffer, select: false },
    status: {
      type: String,
      enum: ['PENDING_VERIFICATION', 'VERIFIED', 'LINKED', 'EXPIRED', 'REJECTED'],
      default: 'PENDING_VERIFICATION',
    },
    linkedResourceType: { type: String, enum: ['PACKAGE', 'PICKUP'] },
    linkedResourceId: { type: Schema.Types.ObjectId },
    expiresAt: { type: Date },
  },
  { timestamps: true, collection: 'media_assets' }
);
MediaAssetSchema.index({ objectKey: 1 }, { unique: true });
MediaAssetSchema.index({ condominiumId: 1, status: 1, expiresAt: 1 });
MediaAssetSchema.index({ status: 1, expiresAt: 1 });

// 8. Packages
const PackageSchema = new Schema(
  {
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true },
    protocol: { type: String, required: true },
    apartmentId: { type: Schema.Types.ObjectId, ref: 'Apartment', required: true },
    residentId: { type: Schema.Types.ObjectId, ref: 'Resident' },
    recipientName: { type: String, required: true, trim: true },
    apartmentSnapshot: {
      number: { type: String, required: true },
      block: { type: String, default: '' },
    },
    photoIds: [{ type: Schema.Types.ObjectId, ref: 'MediaAsset', required: true }],
    carrier: { type: String, trim: true },
    trackingCode: { type: String, trim: true },
    packageType: { type: String, trim: true },
    packageCondition: { type: String, trim: true },
    storageLocationId: { type: Schema.Types.ObjectId, ref: 'StorageLocation' },
    storageLocationCodeSnapshot: { type: String },
    notes: { type: String, trim: true },
    status: {
      type: String,
      enum: ['RECEIVED', 'AWAITING_PICKUP', 'DELIVERED', 'INCIDENT', 'RETURNED', 'CANCELLED'],
      default: 'AWAITING_PICKUP',
    },
    receivedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    receivedByNameSnapshot: { type: String, required: true },
    receivedAt: { type: Date, required: true, default: () => new Date() },
    pickupId: { type: Schema.Types.ObjectId, ref: 'Pickup' },
    deliveredAt: { type: Date },
    qrToken: { type: String },
    version: { type: Number, default: 1 },
  },
  { timestamps: true, collection: 'packages' }
);
PackageSchema.index({ condominiumId: 1, protocol: 1 }, { unique: true });
PackageSchema.index({ condominiumId: 1, status: 1, receivedAt: -1, _id: -1 });
PackageSchema.index({ condominiumId: 1, apartmentId: 1, status: 1, receivedAt: -1 });
PackageSchema.index({ condominiumId: 1, residentId: 1, receivedAt: -1 });
PackageSchema.index({ condominiumId: 1, trackingCode: 1 }, { sparse: true });
PackageSchema.index({ qrToken: 1 }, { unique: true, sparse: true });

// 9. Pickups
const PickupSchema = new Schema(
  {
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true },
    protocol: { type: String, required: true },
    packageIds: [{ type: Schema.Types.ObjectId, ref: 'Package', required: true }],
    packageProtocolsSnapshot: [{ type: String, required: true }],
    apartmentId: { type: Schema.Types.ObjectId, ref: 'Apartment', required: true },
    apartmentSnapshot: {
      number: { type: String, required: true },
      block: { type: String, default: '' },
    },
    receiverName: { type: String, required: true, trim: true },
    receiverResidentId: { type: Schema.Types.ObjectId, ref: 'Resident' },
    receiverEmployeeId: { type: Schema.Types.ObjectId, ref: 'ApartmentEmployee' },
    receiverType: {
      type: String,
      enum: ['RECIPIENT', 'RESIDENT', 'EMPLOYEE', 'AUTHORIZED_THIRD_PARTY'],
      required: true,
    },
    authorizationEvidence: { type: String, trim: true },
    signatureAssetId: { type: Schema.Types.ObjectId, ref: 'MediaAsset', required: true },
    signatureHash: { type: String, required: true },
    receiptHash: { type: String, required: true },
    receiptIntegrityTag: { type: String, required: true },
    integrityKeyVersion: { type: String, required: true },
    confirmationText: { type: String, required: true },
    confirmationTextVersion: { type: String, required: true },
    handedOverBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    handedOverByNameSnapshot: { type: String, required: true },
    handedOverAt: { type: Date, required: true, default: () => new Date() },
  },
  { timestamps: true, collection: 'pickups' }
);
PickupSchema.index({ condominiumId: 1, protocol: 1 }, { unique: true });
PickupSchema.index({ condominiumId: 1, handedOverAt: -1, _id: -1 });

// 10. Package Events (append-only)
const PackageEventSchema = new Schema(
  {
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true },
    packageId: { type: Schema.Types.ObjectId, ref: 'Package', required: true },
    eventType: { type: String, required: true },
    performedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    source: { type: String, enum: ['USER', 'SYSTEM', 'WEBHOOK'], required: true },
    previousState: { type: Schema.Types.Mixed },
    newState: { type: Schema.Types.Mixed },
    reason: { type: String },
    correlationId: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'package_events' }
);
PackageEventSchema.index({ condominiumId: 1, packageId: 1, createdAt: 1, _id: 1 });

// 11. Audit Logs (append-only)
const AuditLogSchema = new Schema(
  {
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    actorRole: { type: String },
    action: { type: String, required: true },
    resourceType: { type: String, required: true },
    resourceId: { type: String },
    changes: { type: Schema.Types.Mixed },
    reason: { type: String },
    requestId: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'audit_logs' }
);
AuditLogSchema.index({ condominiumId: 1, createdAt: -1, _id: -1 });

// 12. Notifications
const NotificationSchema = new Schema(
  {
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true },
    packageId: { type: Schema.Types.ObjectId, ref: 'Package', required: true },
    residentId: { type: Schema.Types.ObjectId, ref: 'Resident', required: true },
    apartmentEmployeeId: { type: Schema.Types.ObjectId, ref: 'ApartmentEmployee' },
    purpose: {
      type: String,
      enum: ['PACKAGE_ARRIVED', 'PICKUP_REMINDER', 'PICKUP_RECEIPT'],
      default: 'PACKAGE_ARRIVED',
    },
    templateName: { type: String, required: true },
    templateLanguage: { type: String, default: 'pt_BR' },
    status: {
      type: String,
      enum: [
        'PENDING',
        'PROCESSING',
        'ACCEPTED',
        'SENT',
        'DELIVERED',
        'READ',
        'FAILED',
        'UNKNOWN',
        'SKIPPED',
        'CANCELLED',
      ],
      default: 'PENDING',
    },
    dedupeKey: { type: String, required: true },
    providerMessageId: { type: String },
    lastErrorCode: { type: String },
    lastErrorMessage: { type: String },
  },
  { timestamps: true, collection: 'notifications' }
);
NotificationSchema.index({ condominiumId: 1, dedupeKey: 1 }, { unique: true });
NotificationSchema.index({ condominiumId: 1, packageId: 1, createdAt: 1, _id: 1 });
NotificationSchema.index({ providerMessageId: 1 }, { sparse: true });

// 13. Notification Attempts
const NotificationAttemptSchema = new Schema(
  {
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true },
    notificationId: { type: Schema.Types.ObjectId, ref: 'Notification', required: true },
    attemptNumber: { type: Number, required: true },
    providerMessageId: { type: String },
    outcome: {
      type: String,
      enum: ['ACCEPTED', 'RETRYABLE_ERROR', 'PERMANENT_ERROR', 'INDETERMINATE', 'SKIPPED'],
      required: true,
    },
    errorCode: { type: String },
    errorMessage: { type: String },
  },
  { timestamps: true, collection: 'notification_attempts' }
);
NotificationAttemptSchema.index({ notificationId: 1, attemptNumber: 1 });

// 14. Outbox Events
const OutboxEventSchema = new Schema(
  {
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true },
    eventType: { type: String, required: true },
    referenceId: { type: Schema.Types.ObjectId, required: true },
    dedupeKey: { type: String, required: true },
    status: {
      type: String,
      enum: ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED', 'UNKNOWN'],
      default: 'PENDING',
    },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    nextAttemptAt: { type: Date, default: () => new Date() },
    leaseUntil: { type: Date },
    claimToken: { type: String },
    lastError: { type: String },
  },
  { timestamps: true, collection: 'outbox_events' }
);
OutboxEventSchema.index({ status: 1, nextAttemptAt: 1, leaseUntil: 1 });
OutboxEventSchema.index({ dedupeKey: 1 }, { unique: true });

// 15. Webhook Events
const WebhookEventSchema = new Schema(
  {
    provider: { type: String, required: true },
    dedupeKey: { type: String, required: true },
    providerMessageId: { type: String },
    statusValue: { type: String },
    providerErrorCode: { type: Number },
    processedAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true, collection: 'webhook_events' }
);
WebhookEventSchema.index({ provider: 1, dedupeKey: 1 }, { unique: true });

// 16. Idempotency Keys
const IdempotencyKeySchema = new Schema(
  {
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true },
    operation: { type: String, required: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    key: { type: String, required: true },
    fingerprint: { type: String, required: true },
    statusCode: { type: Number, required: true },
    responseBody: { type: Schema.Types.Mixed, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, collection: 'idempotency_keys' }
);
IdempotencyKeySchema.index(
  { condominiumId: 1, operation: 1, actorId: 1, key: 1 },
  { unique: true }
);
IdempotencyKeySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// 17. Counters
const CounterSchema = new Schema(
  {
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true },
    key: { type: String, required: true },
    seq: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'counters' }
);
CounterSchema.index({ condominiumId: 1, key: 1 }, { unique: true });

// 18. Settings
const SettingsSchema = new Schema(
  {
    condominiumId: { type: Schema.Types.ObjectId, ref: 'Condominium', required: true },
    condominiumName: { type: String, required: true },
    timezone: { type: String, default: 'America/Fortaleza' },
    allowThirdPartyPickup: { type: Boolean, default: true },
    requireThirdPartyEvidence: { type: Boolean, default: true },
    whatsappNotificationsEnabled: { type: Boolean, default: true },
    reminderIntervalsDays: { type: [Number], default: [1, 3, 7] },
    confirmationTextVersion: { type: String, default: 'v1' },
    version: { type: Number, default: 1 },
  },
  { timestamps: true, collection: 'settings' }
);
SettingsSchema.index({ condominiumId: 1 }, { unique: true });

// 19. IP Rate Limits (persistent login lockout)
const IpRateLimitSchema = new Schema(
  {
    key: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    windowStartedAt: { type: Date, required: true },
    blockedUntil: { type: Date },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, collection: 'ip_rate_limits' }
);
IpRateLimitSchema.index({ key: 1 }, { unique: true });
IpRateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getModel(name: string, schema: Schema): Model<any> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (mongoose.models[name] as Model<any>) || mongoose.model<any>(name, schema);
}

export const CondominiumModel = getModel('Condominium', CondominiumSchema);
export const UserModel = getModel('User', UserSchema);
export const SessionModel = getModel('Session', SessionSchema);
export const ApartmentModel = getModel('Apartment', ApartmentSchema);
export const ResidentModel = getModel('Resident', ResidentSchema);
export const ApartmentEmployeeModel = getModel('ApartmentEmployee', ApartmentEmployeeSchema);
export const StorageLocationModel = getModel('StorageLocation', StorageLocationSchema);
export const MediaAssetModel = getModel('MediaAsset', MediaAssetSchema);
export const PackageModel = getModel('Package', PackageSchema);
export const PickupModel = getModel('Pickup', PickupSchema);
export const PackageEventModel = getModel('PackageEvent', PackageEventSchema);
export const AuditLogModel = getModel('AuditLog', AuditLogSchema);
export const NotificationModel = getModel('Notification', NotificationSchema);
export const NotificationAttemptModel = getModel('NotificationAttempt', NotificationAttemptSchema);
export const OutboxEventModel = getModel('OutboxEvent', OutboxEventSchema);
export const WebhookEventModel = getModel('WebhookEvent', WebhookEventSchema);
export const IdempotencyKeyModel = getModel('IdempotencyKey', IdempotencyKeySchema);
export const CounterModel = getModel('Counter', CounterSchema);
export const SettingsModel = getModel('Settings', SettingsSchema);
export const IpRateLimitModel = getModel('IpRateLimit', IpRateLimitSchema);
