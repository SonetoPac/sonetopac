import { NextResponse } from 'next/server';
import { requireAuth } from '@/modules/auth/session';
import { MediaAssetModel, PickupModel, SettingsModel } from '@/modules/models';
import { getStorageAdapter } from '@/integrations/storage';
import { generateReceiptPdf } from '@/lib/receipt';
import { jsonError } from '@/lib/http/response';
import { AppError } from '@/lib/errors';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuth();
    const { id } = await context.params;

    const pickup = await PickupModel.findOne({
      _id: id,
      condominiumId: auth.condominiumId,
    }).lean();
    if (!pickup) throw new AppError('NOT_FOUND', 'Comprovante não encontrado.');

    const settings = await SettingsModel.findOne({ condominiumId: auth.condominiumId }).lean();
    const sigAsset = await MediaAssetModel.findById(pickup.signatureAssetId).lean();
    const storage = getStorageAdapter();
    const sigBuffer = sigAsset
      ? await storage.getObjectBuffer(sigAsset.objectKey)
      : Buffer.alloc(0);

    const aptLabel = pickup.apartmentSnapshot.block
      ? `${pickup.apartmentSnapshot.block} - ${pickup.apartmentSnapshot.number}`
      : pickup.apartmentSnapshot.number;

    const pdfBytes = await generateReceiptPdf({
      protocol: pickup.protocol,
      condominiumName: settings?.condominiumName ?? 'Condomínio Soneto',
      apartmentLabel: aptLabel,
      packageProtocols: pickup.packageProtocolsSnapshot,
      receiverName: pickup.receiverName,
      receiverType: pickup.receiverType,
      handedOverByName: pickup.handedOverByNameSnapshot,
      handedOverAtIso: pickup.handedOverAt.toISOString(),
      confirmationText: pickup.confirmationText,
      receiptHash: pickup.receiptHash,
      signaturePngBuffer: sigBuffer,
    });

    return new NextResponse(new Uint8Array(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="comprovante-${pickup.protocol}.pdf"`,
        'Cache-Control': 'private, no-store, no-cache, must-revalidate',
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
