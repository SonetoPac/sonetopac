export type FieldOrigin =
  | 'barcode'
  | 'qrcode'
  | 'ocr'
  | 'registry'
  | 'rule'
  | 'manual';

export type ScannedCodeKind =
  | 'tracking'
  | 'order'
  | 'product_ean'
  | 'url_qr'
  | 'routing'
  | 'unknown';

export interface ScannedCode {
  rawValue: string;
  format: string;
  source: 'camera' | 'image' | 'keyboard_wedge';
  scannedAt: string;
  kind: ScannedCodeKind;
  carrierHint?: string;
}

export interface OcrResult {
  rawText: string;
  lines: string[];
  confidence: number;
  durationMs: number;
  language: string;
  status: 'ok' | 'empty' | 'low_confidence' | 'timeout' | 'cancelled' | 'error';
  errorMessage?: string;
}

export interface InterpretedField<T = string> {
  value: T;
  origin: FieldOrigin;
  needsReview: boolean;
}

export interface InterpretedLabel {
  recipientName?: InterpretedField<string>;
  senderName?: InterpretedField<string>;
  trackingCode?: InterpretedField<string>;
  carrier?: InterpretedField<string>;
  orderId?: InterpretedField<string>;
  apartment?: InterpretedField<string>;
  cep?: InterpretedField<string>;
  address?: InterpretedField<string>;
  warnings: string[];
  rawCodes: ScannedCode[];
}

export type MatchClassification = 'strong' | 'probable' | 'ambiguous' | 'none';

export interface ResidentMatchCandidate {
  residentId: string;
  name: string;
  apartmentId: string;
  apartmentNumber: string;
  score: number;
  reasons: string[];
  classification: MatchClassification;
}

export interface ResidentMatchResponse {
  classification: MatchClassification;
  candidates: ResidentMatchCandidate[];
  preselectedResidentId?: string;
  preselectedApartmentId?: string;
}

export type SmartLabelUiState =
  | 'idle'
  | 'initializing_camera'
  | 'scanning'
  | 'processing_image'
  | 'interpreting'
  | 'matching_resident'
  | 'awaiting_confirmation'
  | 'registering'
  | 'registered'
  | 'recoverable_error'
  | 'notification_error';

export const SMART_LABELS_ENABLED =
  process.env.NEXT_PUBLIC_SMART_LABELS_ENABLED !== 'false';
