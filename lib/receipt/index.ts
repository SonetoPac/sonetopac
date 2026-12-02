import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getEnv } from '@/lib/env';
import { hmacSha256Hex, sha256Hex, timingSafeEqualStrings } from '@/lib/security/crypto';

export interface CanonicalReceiptData {
  protocol: string;
  condominiumId: string;
  apartmentLabel: string;
  packageProtocols: string[];
  receiverName: string;
  receiverType: string;
  handedOverByName: string;
  handedOverAtIso: string;
  signatureHash: string;
  confirmationTextVersion: string;
}

export function computeReceiptIntegrity(data: CanonicalReceiptData): {
  receiptHash: string;
  receiptIntegrityTag: string;
  integrityKeyVersion: string;
} {
  const env = getEnv();
  const canonical = JSON.stringify(data);
  const receiptHash = sha256Hex(canonical);
  const receiptIntegrityTag = hmacSha256Hex(receiptHash, env.RECEIPT_INTEGRITY_KEY);
  return {
    receiptHash,
    receiptIntegrityTag,
    integrityKeyVersion: env.RECEIPT_INTEGRITY_KEY_VERSION,
  };
}

export function verifyReceiptIntegrity(
  data: CanonicalReceiptData,
  expectedHash: string,
  expectedTag: string
): boolean {
  const computed = computeReceiptIntegrity(data);
  return (
    timingSafeEqualStrings(computed.receiptHash, expectedHash) &&
    timingSafeEqualStrings(computed.receiptIntegrityTag, expectedTag)
  );
}

export async function generateReceiptPdf(params: {
  protocol: string;
  condominiumName: string;
  apartmentLabel: string;
  packageProtocols: string[];
  receiverName: string;
  receiverType: string;
  handedOverByName: string;
  handedOverAtIso: string;
  confirmationText: string;
  receiptHash: string;
  signaturePngBuffer: Buffer;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  let y = 780;
  const draw = (text: string, size = 11, isBold = false) => {
    page.drawText(text, {
      x: 50,
      y,
      size,
      font: isBold ? bold : font,
      color: rgb(0.09, 0.21, 0.35),
    });
    y -= size + 8;
  };

  draw('SonetoPac — Comprovante de Retirada de Encomenda', 16, true);
  y -= 6;
  draw(`Condomínio: ${params.condominiumName}`, 11);
  draw(`Protocolo da Retirada: ${params.protocol}`, 12, true);
  draw(`Unidade: ${params.apartmentLabel}`, 11);
  draw(`Recebedor: ${params.receiverName} (${params.receiverType})`, 11);
  draw(`Porteiro responsável: ${params.handedOverByName}`, 11);
  draw(`Data/Hora (UTC): ${params.handedOverAtIso}`, 11);
  y -= 6;
  draw(`Encomendas entregues (${params.packageProtocols.length}):`, 11, true);
  for (const p of params.packageProtocols.slice(0, 20)) {
    draw(`• ${p}`, 10);
  }
  y -= 6;
  draw(`Termo: ${params.confirmationText}`, 9);
  y -= 10;
  draw('Assinatura do recebedor:', 11, true);

  try {
    const png = await doc.embedPng(params.signaturePngBuffer);
    const dims = png.scaleToFit(240, 100);
    page.drawImage(png, { x: 50, y: y - dims.height, width: dims.width, height: dims.height });
    y -= dims.height + 16;
  } catch {
    draw('[Assinatura registrada em arquivo privado]', 10);
  }

  draw(`Integridade (SHA-256): ${params.receiptHash.slice(0, 32)}...`, 8);

  return doc.save();
}
