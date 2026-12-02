import { getEnv } from '@/lib/env';
import type { WhatsAppAdapter } from '@/integrations/whatsapp/port';
import { WhatsAppCloudApiAdapter } from '@/integrations/whatsapp/cloud-api.adapter';
import { WhatsAppSimulatorAdapter } from '@/integrations/whatsapp/simulator.adapter';

const simulator = new WhatsAppSimulatorAdapter();
const cloudApi = new WhatsAppCloudApiAdapter();

export function getWhatsAppAdapter(): WhatsAppAdapter {
  const env = getEnv();
  if (env.WHATSAPP_ADAPTER === 'cloud_api' && env.WHATSAPP_ENABLED) {
    return cloudApi;
  }
  return simulator;
}

export function getWhatsAppSimulator(): WhatsAppSimulatorAdapter {
  return simulator;
}
