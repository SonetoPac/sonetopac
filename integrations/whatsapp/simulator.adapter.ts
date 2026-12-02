import crypto from 'node:crypto';
import type {
  SendPackageNotificationInput,
  WhatsAppAdapter,
  WhatsAppSendOutcome,
} from '@/integrations/whatsapp/port';

export class WhatsAppSimulatorAdapter implements WhatsAppAdapter {
  private nextOutcome: WhatsAppSendOutcome | null = null;

  setNextOutcome(outcome: WhatsAppSendOutcome | null): void {
    this.nextOutcome = outcome;
  }

  async sendPackageArrived(_input: SendPackageNotificationInput): Promise<WhatsAppSendOutcome> {
    if (this.nextOutcome) {
      const out = this.nextOutcome;
      this.nextOutcome = null;
      return out;
    }
    return {
      kind: 'ACCEPTED',
      providerMessageId: `wamid.sim.${crypto.randomUUID()}`,
    };
  }
}
