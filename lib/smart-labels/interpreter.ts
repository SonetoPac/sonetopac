import type {
  InterpretedField,
  InterpretedLabel,
  OcrResult,
  ScannedCode,
} from '@/lib/smart-labels/types';

export function stripHtmlAndControl(input: string): string {
  return input
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeText(input: string): string {
  return stripHtmlAndControl(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function fixOcrDigits(input: string): string {
  return input
    .replace(/[Oo]/g, '0')
    .replace(/[Il|]/g, '1')
    .replace(/B/g, '8')
    .replace(/S/g, '5')
    .replace(/Z/g, '2');
}

export function normalizeApartment(raw: string): string {
  const cleaned = fixOcrDigits(raw).replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  return cleaned.slice(0, 10);
}

const CARRIER_RULES: Array<{ name: string; keywords: RegExp }> = [
  { name: 'Correios', keywords: /\b(correios|sedex|pac\b|ect)\b/i },
  { name: 'Mercado Livre', keywords: /\b(mercado\s*livre|mercado\s*envios|meli|mlb)\b/i },
  { name: 'Shopee', keywords: /\b(shopee|spx\s*express|shopee\s*xpress)\b/i },
  { name: 'Amazon', keywords: /\b(amazon|amzl|amazon\.com\.br)\b/i },
  { name: 'Jadlog', keywords: /\b(jadlog)\b/i },
  { name: 'Loggi', keywords: /\b(loggi)\b/i },
  { name: 'Total Express', keywords: /\b(total\s*express)\b/i },
  { name: 'J&T Express', keywords: /\b(j\s*&\s*t|jt\s*express)\b/i },
];

function detectCarrierFromText(text: string): string | undefined {
  for (const rule of CARRIER_RULES) {
    if (rule.keywords.test(text)) return rule.name;
  }
  return undefined;
}

function extractTrackingFromOcr(text: string): { code: string; carrierHint?: string } | undefined {
  const upper = text.toUpperCase();

  // Correios S10 (with contextual OCR digit repair on the 9 middle digits)
  const correios = upper.match(/\b([A-Z]{2})([0-9OILBSZ]{9})(BR)\b/);
  if (correios) {
    return {
      code: `${correios[1]}${fixOcrDigits(correios[2])}${correios[3]}`,
      carrierHint: 'Correios',
    };
  }

  // Amazon TBA/TBR
  const amazon = upper.match(/\b(TB[AR][0-9OIL]{9,15})\b/);
  if (amazon) {
    return {
      code: amazon[1].slice(0, 3) + fixOcrDigits(amazon[1].slice(3)),
      carrierHint: 'Amazon',
    };
  }

  // Shopee BR...
  const shopee = upper.match(/\b(BR[0-9]{10,15}[A-Z0-9]?)\b/);
  if (shopee) {
    return { code: shopee[1], carrierHint: 'Shopee' };
  }

  // Mercado Livre MELI/MLB
  const meli = upper.match(/\b((?:MELI|MLB)[A-Z0-9]{6,20})\b/);
  if (meli) {
    return { code: meli[1], carrierHint: 'Mercado Livre' };
  }

  // Explicit label "Rastreio:" / "Tracking:"
  const labeled = upper.match(/(?:RASTREIO|RASTREAMENTO|TRACKING|CODIGO|OBJETO)\s*[:#-]?\s*([A-Z0-9-]{8,28})/);
  if (labeled && /\d/.test(labeled[1])) {
    return { code: labeled[1] };
  }

  return undefined;
}

function extractRecipientAndSender(lines: string[]): {
  recipientName?: string;
  senderName?: string;
} {
  let recipientName: string | undefined;
  let senderName: string | undefined;

  for (let i = 0; i < lines.length; i++) {
    const line = stripHtmlAndControl(lines[i]);
    const norm = normalizeText(line);

    if (/^(remetente|de|origem|from)\b/.test(norm)) {
      const inline = line.replace(/^(remetente|de|origem|from)\s*[:\-]?\s*/i, '').trim();
      const candidate = inline.length >= 3 ? inline : stripHtmlAndControl(lines[i + 1] ?? '');
      if (candidate.length >= 3 && !/\d{5}/.test(candidate)) {
        senderName = candidate.slice(0, 100);
      }
      continue;
    }

    if (/^(destinatario|para|recebedor|entregar\s+para|to|recipient)\b/.test(norm)) {
      const inline = line
        .replace(/^(destinat[áa]rio|para|recebedor|entregar\s+para|to|recipient)\s*[:\-]?\s*/i, '')
        .trim();
      const candidate = inline.length >= 3 ? inline : stripHtmlAndControl(lines[i + 1] ?? '');
      if (candidate.length >= 3 && !/\d{5}/.test(candidate)) {
        recipientName = candidate.slice(0, 100);
      }
    }
  }

  // Ensure sender is never returned as recipient
  if (recipientName && senderName && normalizeText(recipientName) === normalizeText(senderName)) {
    recipientName = undefined;
  }

  return { recipientName, senderName };
}

function extractApartment(text: string): string | undefined {
  const match = text.match(
    /\b(?:ap(?:to|t|artamento)?\.?|unid(?:ade)?\.?)\s*[:#-]?\s*([0-9OIL]{1,4}[A-Za-z]?)\b/i
  );
  if (!match) return undefined;
  const normalized = normalizeApartment(match[1]);
  return normalized.length >= 1 ? normalized : undefined;
}

function extractCep(text: string): string | undefined {
  const match = text.match(/\b(\d{5})[-\s]?(\d{3})\b/);
  return match ? `${match[1]}-${match[2]}` : undefined;
}

function extractOrderId(text: string): string | undefined {
  const match = text.match(/\b(?:pedido|order|nf-?e?)\s*[:#-]?\s*([A-Z0-9-]{5,24})\b/i);
  return match ? match[1].toUpperCase() : undefined;
}

export function interpretLabel(input: {
  codes: ScannedCode[];
  ocr?: OcrResult | null;
}): InterpretedLabel {
  const warnings: string[] = [];
  const rawCodes = input.codes ?? [];
  const ocrText = input.ocr?.rawText ? stripHtmlAndControl(input.ocr.rawText) : '';
  const ocrLines = (input.ocr?.lines ?? []).map(stripHtmlAndControl).filter(Boolean);

  // Warn if QR code contains a URL (treated strictly as untrusted data)
  if (rawCodes.some((c) => c.kind === 'url_qr')) {
    warnings.push('QR Code com URL detectado e ignorado por segurança.');
  }

  // 1. Tracking code: prioritize barcode tracking over OCR
  let trackingCode: InterpretedField<string> | undefined;
  let carrierHintFromCode: string | undefined;

  const barcodeTracking = rawCodes.find((c) => c.kind === 'tracking');
  if (barcodeTracking) {
    trackingCode = {
      value: barcodeTracking.rawValue.toUpperCase(),
      origin: barcodeTracking.format === 'QR_CODE' ? 'qrcode' : 'barcode',
      needsReview: false,
    };
    carrierHintFromCode = barcodeTracking.carrierHint;
  } else if (ocrText) {
    const ocrTracking = extractTrackingFromOcr(ocrText);
    if (ocrTracking) {
      trackingCode = {
        value: ocrTracking.code,
        origin: 'ocr',
        needsReview: (input.ocr?.confidence ?? 0) < 70,
      };
      carrierHintFromCode = ocrTracking.carrierHint;
    }
  }

  // 2. Carrier: prioritize explicit OCR keyword, fallback to code pattern hint
  let carrier: InterpretedField<string> | undefined;
  const ocrCarrier = ocrText ? detectCarrierFromText(ocrText) : undefined;
  if (ocrCarrier) {
    carrier = { value: ocrCarrier, origin: 'ocr', needsReview: false };
  } else if (carrierHintFromCode) {
    carrier = { value: carrierHintFromCode, origin: 'rule', needsReview: true };
  }

  // 3. Recipient & Sender from OCR
  const { recipientName: recName, senderName: sndName } = extractRecipientAndSender(ocrLines);
  const lowConf = (input.ocr?.confidence ?? 100) < 65;

  const recipientName: InterpretedField<string> | undefined = recName
    ? { value: recName, origin: 'ocr', needsReview: lowConf }
    : undefined;

  const senderName: InterpretedField<string> | undefined = sndName
    ? { value: sndName, origin: 'ocr', needsReview: true }
    : undefined;

  // 4. Apartment, CEP, Order ID
  const apt = ocrText ? extractApartment(ocrText) : undefined;
  const apartment: InterpretedField<string> | undefined = apt
    ? { value: apt, origin: 'ocr', needsReview: lowConf }
    : undefined;

  const cepVal = ocrText ? extractCep(ocrText) : undefined;
  const cep: InterpretedField<string> | undefined = cepVal
    ? { value: cepVal, origin: 'ocr', needsReview: false }
    : undefined;

  const orderVal = ocrText ? extractOrderId(ocrText) : undefined;
  const orderId: InterpretedField<string> | undefined = orderVal
    ? { value: orderVal, origin: 'ocr', needsReview: true }
    : undefined;

  if (input.ocr?.status === 'low_confidence') {
    warnings.push('Baixa confiança na leitura do texto. Revise os campos antes de confirmar.');
  } else if (input.ocr?.status === 'timeout') {
    warnings.push('Tempo limite do OCR excedido. Você pode preencher os dados manualmente.');
  }

  return {
    recipientName,
    senderName,
    trackingCode,
    carrier,
    orderId,
    apartment,
    cep,
    warnings,
    rawCodes,
  };
}
