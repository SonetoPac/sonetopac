import ExcelJS from 'exceljs';

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function sanitizeCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (FORMULA_PREFIX.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function buildCsv(headers: string[], rows: unknown[][]): string {
  const escapeCsv = (cell: string) => {
    const safe = sanitizeCell(cell);
    if (safe.includes('"') || safe.includes(',') || safe.includes('\n')) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };

  const lines = [
    headers.map(escapeCsv).join(','),
    ...rows.map((r) => r.map((c) => escapeCsv(String(c ?? ''))).join(',')),
  ];
  return '\uFEFF' + lines.join('\r\n');
}

export async function buildXlsx(
  sheetName: string,
  headers: string[],
  rows: unknown[][]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.addRow(headers.map((h) => sanitizeCell(h)));
  for (const row of rows) {
    sheet.addRow(row.map((c) => sanitizeCell(c)));
  }
  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
