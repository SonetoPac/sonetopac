import 'server-only';
import { z } from 'zod';
import { LEGACY_PICKUP_REMINDER_TEMPLATE } from '@/integrations/whatsapp/templates';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_URL: z.string().url().default('http://localhost:3000'),
  APP_TIMEZONE: z.string().default('America/Fortaleza'),

  // MongoDB
  MONGODB_URI: z.string().optional(),
  MONGODB_DATABASE: z.string().default('sonetopac_dev'),
  MONGODB_TEST_URI: z.string().optional(),
  MONGODB_TEST_DATABASE: z.string().default('sonetopac_test'),

  // Auth & Security
  AUTH_SECRET: z.string().min(16).default('dev-auth-secret-change-in-production-32'),
  RECEIPT_INTEGRITY_KEY: z
    .string()
    .min(16)
    .default('dev-receipt-hmac-key-change-in-production-32'),
  RECEIPT_INTEGRITY_KEY_VERSION: z.string().default('v1'),
  MFA_ENCRYPTION_KEY: z
    .string()
    .min(16)
    .default('dev-mfa-encryption-key-32-bytes-ok'),

  // WhatsApp
  WHATSAPP_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  WHATSAPP_ADAPTER: z.enum(['simulator', 'cloud_api']).default('simulator'),
  WHATSAPP_KEY: z.string().optional(),
  WHATSAPP_ACCESS_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_NUMBER: z.string().optional(),
  WHATSAPP_BUSINESS_ACCOUNT_ID: z.string().optional(),
  WHATSAPP_IDENTIFICATION: z.string().optional(),
  WHATSAPP_API_VERSION: z.string().default('v21.0'),
  WHATSAPP_APP_SECRET: z.string().optional(),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().optional(),
  WHATSAPP_TEMPLATE_NAME: z.string().default(LEGACY_PICKUP_REMINDER_TEMPLATE),
  WHATSAPP_TEMPLATE_LANGUAGE: z.string().default('pt_BR'),
  WHATSAPP_ARRIVAL_TEMPLATE_NAME: z.enum(['pacote', 'retirada_pacote', 'encomenda_entregue']).default('pacote'),
  WHATSAPP_PACKAGE_HEADER_IMAGE_URL: z.url({ protocol: /^https$/ }).or(z.literal('')).optional(),
  WHATSAPP_TEST_RECIPIENT: z.string().optional(),

  // Storage
  STORAGE_PROVIDER: z.enum(['local', 'gridfs', 's3', 'memory']).default('local'),
  STORAGE_BUCKET: z.string().optional(),
  STORAGE_REGION: z.string().default('us-east-1'),
  STORAGE_ENDPOINT: z.string().optional(),
  STORAGE_ACCESS_KEY: z.string().optional(),
  STORAGE_SECRET_KEY: z.string().optional(),

  // Queue & Cron
  QUEUE_PROVIDER: z.enum(['mongodb_outbox']).default('mongodb_outbox'),
  QUEUE_SECRET: z.string().default('dev-queue-secret-change-in-prod'),
  CRON_SECRET: z.string().default('dev-cron-secret-change-in-prod'),

  // Observability
  MONITORING_DSN: z.string().optional(),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (cachedEnv) return cachedEnv;

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const env = parsed.data;

  if (env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') {
    if (!env.MONGODB_URI) {
      throw new Error('MONGODB_URI is required in production');
    }
    if (env.WHATSAPP_ENABLED && env.WHATSAPP_ADAPTER === 'cloud_api') {
      if (
        !(env.WHATSAPP_ACCESS_TOKEN || env.WHATSAPP_KEY) ||
        !(env.WHATSAPP_PHONE_NUMBER_ID || env.WHATSAPP_NUMBER)
      ) {
        throw new Error('WhatsApp Cloud API credentials are required when WHATSAPP_ENABLED=true');
      }
    }
  }

  cachedEnv = env;
  return env;
}

export function resetEnvCache(): void {
  cachedEnv = null;
}
