'use client';

import type { OcrResult } from '@/lib/smart-labels/types';

type TesseractWorker = Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>>;

let sharedWorker: TesseractWorker | null = null;
let sharedLang = '';

/**
 * Mild grayscale + contrast stretch preprocessing tuned for thermal shipping labels.
 * Avoids aggressive binarization that destroys thin or low-contrast print.
 */
export function preprocessCanvasForOcr(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;

  ctx.drawImage(source, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  let minLum = 255;
  let maxLum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }

  const range = Math.max(1, maxLum - minLum);
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const stretched = Math.max(0, Math.min(255, Math.round(((lum - minLum) / range) * 255)));
    data[i] = stretched;
    data[i + 1] = stretched;
    data[i + 2] = stretched;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

export async function runLocalOcr(
  source: HTMLCanvasElement | Blob,
  options?: {
    language?: string;
    timeoutMs?: number;
    signal?: AbortSignal;
    onProgress?: (progress: { status: string; percent: number }) => void;
  }
): Promise<OcrResult> {
  const language = options?.language ?? 'por+eng';
  const timeoutMs = options?.timeoutMs ?? 20_000;
  const startedAt = performance.now();

  if (options?.signal?.aborted) {
    return {
      rawText: '',
      lines: [],
      confidence: 0,
      durationMs: 0,
      language,
      status: 'cancelled',
    };
  }

  try {
    const { createWorker } = await import('tesseract.js');

    if (!sharedWorker || sharedLang !== language) {
      if (sharedWorker) {
        await sharedWorker.terminate();
        sharedWorker = null;
      }
      sharedWorker = await createWorker(language, 1, {
        logger: (m) => {
          if (options?.onProgress && typeof m.progress === 'number') {
            options.onProgress({
              status: m.status,
              percent: Math.round(m.progress * 100),
            });
          }
        },
      });
      sharedLang = language;
    }

    const input =
      source instanceof HTMLCanvasElement ? preprocessCanvasForOcr(source) : source;

    const recognizePromise = sharedWorker.recognize(input);
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

    const racePromises: Array<Promise<Awaited<typeof recognizePromise> | 'TIMEOUT' | 'CANCELLED'>> = [
      recognizePromise,
      new Promise<'TIMEOUT'>((resolve) => {
        timeoutHandle = setTimeout(() => resolve('TIMEOUT'), timeoutMs);
      }),
    ];

    if (options?.signal) {
      racePromises.push(
        new Promise<'CANCELLED'>((resolve) => {
          options.signal?.addEventListener('abort', () => resolve('CANCELLED'), { once: true });
        })
      );
    }

    const outcome = await Promise.race(racePromises);
    if (timeoutHandle) clearTimeout(timeoutHandle);

    const durationMs = Math.round(performance.now() - startedAt);

    if (outcome === 'TIMEOUT') {
      return {
        rawText: '',
        lines: [],
        confidence: 0,
        durationMs,
        language,
        status: 'timeout',
        errorMessage: 'Tempo limite excedido no reconhecimento de texto.',
      };
    }

    if (outcome === 'CANCELLED') {
      return {
        rawText: '',
        lines: [],
        confidence: 0,
        durationMs,
        language,
        status: 'cancelled',
      };
    }

    const rawText = (outcome.data.text ?? '').trim();
    const confidence = Math.round(outcome.data.confidence ?? 0);
    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (!rawText) {
      return {
        rawText: '',
        lines: [],
        confidence,
        durationMs,
        language,
        status: 'empty',
        errorMessage: 'Nenhum texto legível encontrado na etiqueta.',
      };
    }

    return {
      rawText,
      lines,
      confidence,
      durationMs,
      language,
      status: confidence < 45 ? 'low_confidence' : 'ok',
    };
  } catch (err) {
    return {
      rawText: '',
      lines: [],
      confidence: 0,
      durationMs: Math.round(performance.now() - startedAt),
      language,
      status: 'error',
      errorMessage: err instanceof Error ? err.message : 'Erro ao executar OCR local.',
    };
  }
}

export async function terminateOcrWorker(): Promise<void> {
  if (sharedWorker) {
    try {
      await sharedWorker.terminate();
    } catch {
      // Ignore termination errors
    }
    sharedWorker = null;
    sharedLang = '';
  }
}
