import 'dotenv/config';
import mongoose from 'mongoose';
import * as models from '@/modules/models';

export async function ensureAllIndexes(): Promise<void> {
  const modelList = [
    models.CondominiumModel,
    models.UserModel,
    models.SessionModel,
    models.ApartmentModel,
    models.ResidentModel,
    models.ApartmentEmployeeModel,
    models.StorageLocationModel,
    models.MediaAssetModel,
    models.PackageModel,
    models.PickupModel,
    models.PackageEventModel,
    models.AuditLogModel,
    models.NotificationModel,
    models.NotificationAttemptModel,
    models.OutboxEventModel,
    models.WebhookEventModel,
    models.IdempotencyKeyModel,
    models.CounterModel,
    models.SettingsModel,
  ];

  for (const model of modelList) {
    await model.createIndexes();
  }
}

if (require.main === module) {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DATABASE ?? 'sonetopac_dev';
  if (!uri) {
    console.error('MONGODB_URI is required');
    process.exit(1);
  }
  mongoose
    .connect(uri, { dbName })
    .then(() => ensureAllIndexes())
    .then(() => {
      console.log('Indexes ensured successfully');
      return mongoose.disconnect();
    })
    .catch((err) => {
      console.error('Failed to ensure indexes:', err?.message ?? err);
      process.exit(1);
    });
}
