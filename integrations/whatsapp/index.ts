import { getEnv } from '@/lib/env';
import type { WhatsAppAdapter } from '@/integrations/whatsapp/port';
import { WhatsAppCloudApiAdapter } from '@/integrations/whatsapp/cloud-api.adapter';
import { WhatsAppSimulatorAdapter } from '@/integrations/whatsapp/simulator.adapter';

const simulator = new WhatsAppSimulatorAdapter();
const cloudApi = new WhatsAppCloudApiAdapter();

export function getWhatsAppAdapter(): WhatsAppAdapter {
  const env = getEnv();
  const hasToken = Boolean(env.WHATSAPP_ACCESS_TOKEN || env.WHATSAPP_KEY);
  const hasPhoneNumberId = Boolean(env.WHATSAPP_PHONE_NUMBER_ID || env.WHATSAPP_NUMBER);
  if (
    (env.WHATSAPP_ADAPTER === 'cloud_api' && env.WHATSAPP_ENABLED) ||
    (env.NODE_ENV === 'production' && hasToken && hasPhoneNumberId)
  ) {
    return cloudApi;
  }
  return simulator;
}

export function getWhatsAppCloudApi(): WhatsAppCloudApiAdapter {
  return cloudApi;
}

export function getWhatsAppSimulator(): WhatsAppSimulatorAdapter {
  return simulator;
}
