export type WhatsAppSendOutcome =
  | { kind: 'ACCEPTED'; providerMessageId: string; templateName?: string }
  | { kind: 'RETRYABLE_ERROR'; code: string; message: string; retryAfterSeconds?: number }
  | { kind: 'PERMANENT_ERROR'; code: string; message: string }
  | { kind: 'INDETERMINATE'; reason: string };

export interface SendPackageNotificationInput {
  toPhoneE164: string;
  recipientName: string;
  protocol: string;
  pickupToken?: string;
}

export interface SendPickupReminderInput extends SendPackageNotificationInput {
  apartmentLabel: string;
  templateName: string;
  templateLanguage: string;
}

export interface WhatsAppAdapter {
  sendPackageArrived(input: SendPackageNotificationInput): Promise<WhatsAppSendOutcome>;
  sendPickupReminder(input: SendPickupReminderInput): Promise<WhatsAppSendOutcome>;
}
