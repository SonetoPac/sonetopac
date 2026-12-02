export type WhatsAppSendOutcome =
  | { kind: 'ACCEPTED'; providerMessageId: string }
  | { kind: 'RETRYABLE_ERROR'; code: string; message: string; retryAfterSeconds?: number }
  | { kind: 'PERMANENT_ERROR'; code: string; message: string }
  | { kind: 'INDETERMINATE'; reason: string };

export interface SendPackageNotificationInput {
  toPhoneE164: string;
  recipientName: string;
  apartmentLabel: string;
  protocol: string;
  photoBuffer: Buffer;
  photoMimeType: string;
  templateName: string;
  templateLanguage: string;
}

export interface WhatsAppAdapter {
  sendPackageArrived(input: SendPackageNotificationInput): Promise<WhatsAppSendOutcome>;
}
