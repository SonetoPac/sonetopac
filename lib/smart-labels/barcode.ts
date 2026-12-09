import type { ScannedCode, ScannedCodeKind } from '@/lib/smart-labels/types';

export function classifyBarcodeValue(
  rawValue: string,
  format: string
): { kind: ScannedCodeKind; carrierHint?: string } {
  const trimmed = rawValue.trim();
  const upper = trimmed.toUpperCase();
  const fmt = format.toUpperCase();

  // Never treat URLs inside QR codes as tracking codes or executable links
  if (/^https?:\/\//i.test(trimmed) || /^www\./i.test(trimmed)) {
    return { kind: 'url_qr' };
  }

  // Product retail barcodes (EAN-8 / EAN-13) must not be confused with tracking codes
  if (fmt === 'EAN_13' || fmt === 'EAN_8' || fmt === 'UPC_A' || fmt === 'UPC_E') {
    return { kind: 'product_ean' };
  }

  // Correios S10 (e.g., AA123456789BR)
  if (/^[A-Z]{2}\d{9}BR$/.test(upper)) {
    return { kind: 'tracking', carrierHint: 'Correios' };
  }

  // Amazon Logistics (TBA / TBR)
  if (/^TB[AR]\d{9,15}$/.test(upper)) {
    return { kind: 'tracking', carrierHint: 'Amazon' };
  }

  // Shopee Xpress (BR + 11-16 alphanumeric)
  if (/^BR\d{10,16}[A-Z0-9]?$/.test(upper)) {
    return { kind: 'tracking', carrierHint: 'Shopee' };
  }

  // Mercado Livre (MELI / MLB / 11-digit Meli shipment starting with 4)
  if (/^(MELI|MLB)[A-Z0-9]{6,20}$/.test(upper)) {
    return { kind: 'tracking', carrierHint: 'Mercado Livre' };
  }

  // J&T Express (888... 15 digits)
  if (/^888\d{12}$/.test(upper)) {
    return { kind: 'tracking', carrierHint: 'J&T Express' };
  }

  // Jadlog (14 digits)
  if (/^\d{14}$/.test(upper) && fmt !== 'EAN_13') {
    return { kind: 'tracking', carrierHint: 'Jadlog' };
  }

  // Structured JSON in QR Code
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return { kind: 'routing' };
  }

  // Generic alphanumeric logistics identifier (8-32 chars)
  if (/^[A-Z0-9-]{8,32}$/.test(upper) && /\d/.test(upper)) {
    return { kind: 'tracking' };
  }

  return { kind: 'unknown' };
}

export class CodeDeduplicator {
  private readonly seen = new Map<string, number>();
  private readonly windowMs: number;

  constructor(windowMs = 3000) {
    this.windowMs = windowMs;
  }

  shouldAccept(rawValue: string, now = Date.now()): boolean {
    const key = rawValue.trim().toUpperCase();
    if (!key) return false;
    const prev = this.seen.get(key);
    if (prev !== undefined && now - prev < this.windowMs) {
      return false;
    }
    this.seen.set(key, now);
    return true;
  }

  reset(): void {
    this.seen.clear();
  }
}

export function buildScannedCode(
  rawValue: string,
  format: string,
  source: ScannedCode['source']
): ScannedCode {
  const sanitized = rawValue.trim().slice(0, 512);
  const { kind, carrierHint } = classifyBarcodeValue(sanitized, format);
  return {
    rawValue: sanitized,
    format,
    source,
    scannedAt: new Date().toISOString(),
    kind,
    carrierHint,
  };
}

export async function decodeBarcodeFromCanvas(
  canvas: HTMLCanvasElement
): Promise<ScannedCode | null> {
  try {
    const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
      import('@zxing/browser'),
      import('@zxing/library'),
    ]);

    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.CODE_128,
      BarcodeFormat.CODE_39,
      BarcodeFormat.QR_CODE,
      BarcodeFormat.DATA_MATRIX,
      BarcodeFormat.PDF_417,
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.ITF,
    ]);
    hints.set(DecodeHintType.TRY_HARDER, true);

    const reader = new BrowserMultiFormatReader(hints);
    const result = reader.decodeFromCanvas(canvas);
    if (!result) return null;
    const formatName = BarcodeFormat[result.getBarcodeFormat()] ?? 'UNKNOWN';
    return buildScannedCode(result.getText(), formatName, 'image');
  } catch {
    return null;
  }
}

export async function startContinuousVideoScan(
  videoEl: HTMLVideoElement,
  deviceId: string | undefined,
  onCode: (code: ScannedCode) => void
): Promise<{ stop: () => void }> {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
    import('@zxing/browser'),
    import('@zxing/library'),
  ]);

  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.QR_CODE,
    BarcodeFormat.DATA_MATRIX,
    BarcodeFormat.PDF_417,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.ITF,
  ]);

  const reader = new BrowserMultiFormatReader(hints);
  const dedup = new CodeDeduplicator(3000);

  const controls = await reader.decodeFromVideoDevice(deviceId, videoEl, (result) => {
    if (!result) return;
    const text = result.getText();
    if (!dedup.shouldAccept(text)) return;
    const formatName = BarcodeFormat[result.getBarcodeFormat()] ?? 'UNKNOWN';
    onCode(buildScannedCode(text, formatName, 'camera'));
  });

  return {
    stop: () => {
      try {
        controls.stop();
      } catch {
        // Ignore stop errors
      }
    },
  };
}
