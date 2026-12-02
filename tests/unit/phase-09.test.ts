import { describe, it, expect } from 'vitest';
import { buildCsv, buildXlsx, sanitizeCell } from '@/lib/csv';

describe('Phase 09 — Reports & Formula Injection Sanitization', () => {
  it('F09-T05: sanitizes formula-starting cells in CSV', () => {
    expect(sanitizeCell('=CMD("calc")')).toBe("'=CMD(\"calc\")");
    expect(sanitizeCell('+1+1')).toBe("'+1+1");
    expect(sanitizeCell('-1+1')).toBe("'-1+1");
    expect(sanitizeCell('@SUM(A1)')).toBe("'@SUM(A1)");

    const csv = buildCsv(['Nome'], [['=1+1'], ['Maria']]);
    expect(csv).toContain("'=1+1");
    expect(csv).toContain('Maria');
  });

  it('F09-T06: generates valid XLSX buffer', async () => {
    const buf = await buildXlsx('Teste', ['Protocolo', 'Nome'], [['SP-2026-000001', '=EVIL()']]);
    expect(buf.subarray(0, 2).toString('ascii')).toBe('PK'); // ZIP/XLSX magic header
  });
});
