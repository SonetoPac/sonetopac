import { NextResponse } from 'next/server';
import { requireAdmin } from '@/modules/auth/session';
import { NotificationModel, PackageModel } from '@/modules/models';
import { buildCsv, buildXlsx } from '@/lib/csv';
import { jsonError } from '@/lib/http/response';

const MAX_EXPORT_ROWS = 5000;

export async function GET(request: Request) {
  try {
    const auth = await requireAdmin();
    const { searchParams } = new URL(request.url);
    const format = searchParams.get('format') === 'xlsx' ? 'xlsx' : 'csv';
    const type = searchParams.get('type') ?? 'packages';
    const from = searchParams.get('from');
    const to = searchParams.get('to');

    const dateFilter: Record<string, Date> = {};
    if (from) dateFilter.$gte = new Date(from);
    if (to) dateFilter.$lte = new Date(to);

    let headers: string[] = [];
    let rows: unknown[][] = [];

    if (type === 'notifications') {
      const query: Record<string, unknown> = { condominiumId: auth.condominiumId };
      if (Object.keys(dateFilter).length) query.createdAt = dateFilter;
      const items = await NotificationModel.find(query)
        .sort({ createdAt: -1 })
        .limit(MAX_EXPORT_ROWS)
        .lean();
      headers = ['ID', 'Finalidade', 'Status', 'Erro', 'Criado em'];
      rows = items.map((n) => [
        String(n._id),
        n.purpose,
        n.status,
        n.lastErrorMessage ?? '',
        n.createdAt.toISOString(),
      ]);
    } else {
      const query: Record<string, unknown> = { condominiumId: auth.condominiumId };
      if (type === 'pending') query.status = 'AWAITING_PICKUP';
      if (type === 'incidents') query.status = 'INCIDENT';
      if (Object.keys(dateFilter).length) query.receivedAt = dateFilter;

      const items = await PackageModel.find(query)
        .sort({ receivedAt: -1 })
        .limit(MAX_EXPORT_ROWS)
        .lean();

      headers = ['Protocolo', 'Bloco', 'Apartamento', 'Destinatário', 'Status', 'Recebido em'];
      rows = items.map((p) => [
        p.protocol,
        p.apartmentSnapshot.block ?? '',
        p.apartmentSnapshot.number,
        p.recipientName,
        p.status,
        p.receivedAt.toISOString(),
      ]);
    }

    if (format === 'xlsx') {
      const buf = await buildXlsx('Relatorio', headers, rows);
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="relatorio-${type}.xlsx"`,
          'Cache-Control': 'private, no-store',
        },
      });
    }

    const csv = buildCsv(headers, rows);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="relatorio-${type}.csv"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
