import { NextResponse } from 'next/server';
import { requireAdmin } from '@/modules/auth/session';
import { PackageModel } from '@/modules/models';
import { buildCsv, buildXlsx } from '@/lib/csv';
import { jsonError } from '@/lib/http/response';

const MAX_EXPORT_ROWS = 5000;

export async function GET(request: Request) {
  try {
    const auth = await requireAdmin();
    const { searchParams } = new URL(request.url);
    const format = searchParams.get('format') === 'xlsx' ? 'xlsx' : 'csv';
    const status = searchParams.get('status');

    const query: Record<string, unknown> = { condominiumId: auth.condominiumId };
    if (status) query.status = status;

    const items = await PackageModel.find(query)
      .sort({ receivedAt: -1 })
      .limit(MAX_EXPORT_ROWS)
      .lean();

    const headers = ['Protocolo', 'Bloco', 'Apartamento', 'Destinatário', 'Status', 'Recebido em'];
    const rows = items.map((p) => [
      p.protocol,
      p.apartmentSnapshot.block ?? '',
      p.apartmentSnapshot.number,
      p.recipientName,
      p.status,
      p.receivedAt.toISOString(),
    ]);

    if (format === 'xlsx') {
      const buf = await buildXlsx('Encomendas', headers, rows);
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': 'attachment; filename="relatorio-encomendas.xlsx"',
          'Cache-Control': 'private, no-store',
        },
      });
    }

    const csv = buildCsv(headers, rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="relatorio-encomendas.csv"',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
