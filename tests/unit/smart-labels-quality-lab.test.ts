import { describe, expect, it } from 'vitest';
import {
  buildScannedCode,
  classifyBarcodeValue,
  CodeDeduplicator,
} from '@/lib/smart-labels/barcode';
import { interpretLabel, stripHtmlAndControl } from '@/lib/smart-labels/interpreter';
import { matchResidents, type ResidentRecordForMatch } from '@/lib/smart-labels/matcher';

const SYNTHETIC_RESIDENTS: ResidentRecordForMatch[] = [
  { id: 'r1', name: 'Maria Silva', apartmentId: 'a101', apartmentNumber: '101', active: true },
  { id: 'r2', name: 'João Pereira', apartmentId: 'a102', apartmentNumber: '102', active: true },
  { id: 'r3', name: 'Ana Costa', apartmentId: 'a201', apartmentNumber: '201', active: true },
  { id: 'r4', name: 'Carlos Eduardo Lima', apartmentId: 'a202', apartmentNumber: '202', active: true },
  { id: 'r5', name: 'Carlos Eduardo Lima', apartmentId: 'a305', apartmentNumber: '305', active: true }, // Homonym
  { id: 'r6', name: 'Pedro Henrique', apartmentId: 'a301', apartmentNumber: '301', active: false }, // Inactive
  { id: 'r7', name: 'Fernanda Oliveira', apartmentId: 'a401', apartmentNumber: '401', active: true },
];

describe('Smart Labels — Quality Lab (M3, M5, M6, M10, M12)', () => {
  it('classifies logistics barcodes and never confuses EAN-13 product codes or URLs with tracking', () => {
    expect(classifyBarcodeValue('AA123456789BR', 'CODE_128')).toEqual({
      kind: 'tracking',
      carrierHint: 'Correios',
    });
    expect(classifyBarcodeValue('TBA123456789012', 'CODE_128')).toEqual({
      kind: 'tracking',
      carrierHint: 'Amazon',
    });
    expect(classifyBarcodeValue('BR241234567890A', 'CODE_128')).toEqual({
      kind: 'tracking',
      carrierHint: 'Shopee',
    });
    expect(classifyBarcodeValue('MELI987654321', 'CODE_128')).toEqual({
      kind: 'tracking',
      carrierHint: 'Mercado Livre',
    });
    expect(classifyBarcodeValue('7891000100103', 'EAN_13')).toEqual({
      kind: 'product_ean',
    });
    expect(classifyBarcodeValue('https://evil.example/phish?x=1', 'QR_CODE')).toEqual({
      kind: 'url_qr',
    });
  });

  it('deduplicates consecutive identical barcode reads within window', () => {
    const dedup = new CodeDeduplicator(3000);
    expect(dedup.shouldAccept('AA123456789BR', 1000)).toBe(true);
    expect(dedup.shouldAccept('aa123456789br', 2000)).toBe(false);
    expect(dedup.shouldAccept('AA123456789BR', 4500)).toBe(true);
  });

  it('distinguishes sender from recipient and ignores URL QR codes and HTML/XSS payloads', () => {
    const qrUrl = buildScannedCode('https://malicious.test/<script>alert(1)</script>', 'QR_CODE', 'camera');
    const ean = buildScannedCode('7891000100103', 'EAN_13', 'camera');
    const tracking = buildScannedCode('AA123456789BR', 'CODE_128', 'camera');

    const result = interpretLabel({
      codes: [qrUrl, ean, tracking],
      ocr: {
        rawText:
          'CORREIOS SEDEX\nREMETENTE: Loja Exemplo LTDA\nDESTINATÁRIO: <b>Maria Silva</b>\nApto 101 - CEP 59000-000',
        lines: [
          'CORREIOS SEDEX',
          'REMETENTE: Loja Exemplo LTDA',
          'DESTINATÁRIO: <b>Maria Silva</b>',
          'Apto 101 - CEP 59000-000',
        ],
        confidence: 88,
        durationMs: 420,
        language: 'por+eng',
        status: 'ok',
      },
    });

    expect(result.trackingCode?.value).toBe('AA123456789BR');
    expect(result.trackingCode?.origin).toBe('barcode');
    expect(result.carrier?.value).toBe('Correios');
    expect(result.recipientName?.value).toBe('Maria Silva');
    expect(result.senderName?.value).toBe('Loja Exemplo LTDA');
    expect(result.apartment?.value).toBe('101');
    expect(result.cep?.value).toBe('59000-000');
    expect(result.warnings.some((w) => w.includes('URL'))).toBe(true);
    expect(stripHtmlAndControl('<script>x</script>João')).toBe('x João');
  });

  it('repairs contextual OCR digit confusions in Correios tracking codes and apartments', () => {
    const result = interpretLabel({
      codes: [],
      ocr: {
        rawText: 'CORREIOS PAC\nObjeto: AA12O456789BR\nDestinatario: Joao Pereira\nApt: 1O2',
        lines: ['CORREIOS PAC', 'Objeto: AA12O456789BR', 'Destinatario: Joao Pereira', 'Apt: 1O2'],
        confidence: 78,
        durationMs: 500,
        language: 'por+eng',
        status: 'ok',
      },
    });

    expect(result.trackingCode?.value).toBe('AA120456789BR');
    expect(result.apartment?.value).toBe('102');
    expect(result.recipientName?.value).toBe('Joao Pereira');
  });

  it('matches residents accurately, flags homonyms as ambiguous, and excludes inactive residents', () => {
    // Strong exact match
    const strong = matchResidents({ recipientName: 'Maria Silva', apartment: '101' }, SYNTHETIC_RESIDENTS);
    expect(strong.classification).toBe('strong');
    expect(strong.preselectedResidentId).toBe('r1');

    // Homonym without apartment -> MUST be ambiguous (never silently pre-selected)
    const homonym = matchResidents({ recipientName: 'Carlos Eduardo Lima' }, SYNTHETIC_RESIDENTS);
    expect(homonym.classification).toBe('ambiguous');
    expect(homonym.preselectedResidentId).toBeUndefined();
    expect(homonym.candidates.length).toBe(2);

    // Homonym WITH apartment -> resolved cleanly to strong
    const homonymResolved = matchResidents(
      { recipientName: 'Carlos Eduardo Lima', apartment: '305' },
      SYNTHETIC_RESIDENTS
    );
    expect(homonymResolved.classification).toBe('strong');
    expect(homonymResolved.preselectedResidentId).toBe('r5');

    // Inactive resident -> never matched
    const inactive = matchResidents({ recipientName: 'Pedro Henrique', apartment: '301' }, SYNTHETIC_RESIDENTS);
    expect(inactive.classification).toBe('none');
    expect(inactive.candidates.length).toBe(0);

    // OCR typo + apartment -> still matches strongly
    const typo = matchResidents({ recipientName: 'Fernanda Oliveir', apartment: '401' }, SYNTHETIC_RESIDENTS);
    expect(typo.classification).toBe('strong');
    expect(typo.preselectedResidentId).toBe('r7');
  });

  it('meets Quality Lab evaluation thresholds across synthetic multi-carrier fixtures', () => {
    const evalFixtures = [
      {
        code: 'AA987654321BR',
        fmt: 'CODE_128',
        ocr: 'CORREIOS\nDESTINATARIO: Maria Silva\nApto 101',
        expectedCarrier: 'Correios',
        expectedResidentId: 'r1',
      },
      {
        code: 'MELI11223344',
        fmt: 'CODE_128',
        ocr: 'Mercado Livre\nPara: Joao Pereira\nApt 102',
        expectedCarrier: 'Mercado Livre',
        expectedResidentId: 'r2',
      },
      {
        code: 'BR2500112233445',
        fmt: 'CODE_128',
        ocr: 'Shopee Xpress\nDestinatario: Ana Costa\nUnidade 201',
        expectedCarrier: 'Shopee',
        expectedResidentId: 'r3',
      },
      {
        code: 'TBA998877665544',
        fmt: 'CODE_128',
        ocr: 'Amazon\nDestinatario: Fernanda Oliveira\nApto 401',
        expectedCarrier: 'Amazon',
        expectedResidentId: 'r7',
      },
    ];

    let trackingHits = 0;
    let carrierHits = 0;
    let strongHits = 0;
    let falsePositives = 0;

    for (const f of evalFixtures) {
      const scanned = buildScannedCode(f.code, f.fmt, 'camera');
      const interpreted = interpretLabel({
        codes: [scanned],
        ocr: {
          rawText: f.ocr,
          lines: f.ocr.split('\n'),
          confidence: 85,
          durationMs: 300,
          language: 'por+eng',
          status: 'ok',
        },
      });
      if (interpreted.trackingCode?.value === f.code) trackingHits += 1;
      if (interpreted.carrier?.value === f.expectedCarrier) carrierHits += 1;

      const matched = matchResidents(
        {
          recipientName: interpreted.recipientName?.value,
          apartment: interpreted.apartment?.value,
        },
        SYNTHETIC_RESIDENTS
      );
      if (matched.classification === 'strong') {
        if (matched.preselectedResidentId === f.expectedResidentId) strongHits += 1;
        else falsePositives += 1;
      }
    }

    expect(trackingHits / evalFixtures.length).toBeGreaterThanOrEqual(0.95);
    expect(carrierHits / evalFixtures.length).toBeGreaterThanOrEqual(0.95);
    expect(strongHits / evalFixtures.length).toBeGreaterThanOrEqual(0.7);
    expect(falsePositives).toBe(0);
  });
});
