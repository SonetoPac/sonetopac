'use client';

export interface CameraCapabilities {
  torch: boolean;
  zoom: { min: number; max: number; step: number } | null;
  focusMode: boolean;
}

export interface CameraErrorInfo {
  code:
    | 'INSECURE_CONTEXT'
    | 'UNSUPPORTED'
    | 'PERMISSION_DENIED'
    | 'NOT_FOUND'
    | 'IN_USE'
    | 'INIT_FAILED';
  message: string;
}

const MAX_IMAGE_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

export function mapCameraError(err: unknown): CameraErrorInfo {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return {
      code: 'INSECURE_CONTEXT',
      message: 'A câmera exige conexão segura (HTTPS). Use o envio de imagem ou cadastro manual.',
    };
  }
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      code: 'UNSUPPORTED',
      message: 'Este navegador não suporta acesso à câmera. Selecione uma imagem da galeria.',
    };
  }
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      code: 'PERMISSION_DENIED',
      message: 'Permissão da câmera negada. Libere o acesso nas configurações do navegador ou envie uma foto.',
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      code: 'NOT_FOUND',
      message: 'Nenhuma câmera disponível neste dispositivo. Selecione uma imagem ou use o cadastro manual.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      code: 'IN_USE',
      message: 'A câmera está em uso por outro aplicativo. Feche o outro app e tente novamente.',
    };
  }
  return {
    code: 'INIT_FAILED',
    message: 'Não foi possível iniciar a câmera. Tente novamente ou selecione uma imagem.',
  };
}

export async function listVideoInputDevices(): Promise<MediaDeviceInfo[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [];
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((d) => d.kind === 'videoinput');
}

export async function startCameraStream(deviceId?: string): Promise<MediaStream> {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    throw new DOMException('Insecure context', 'SecurityError');
  }
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new DOMException('Unsupported', 'NotSupportedError');
  }

  const videoConstraints: MediaTrackConstraints = deviceId
    ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
    : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } };

  return navigator.mediaDevices.getUserMedia({
    video: videoConstraints,
    audio: false,
  });
}

export function stopCameraStream(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore already stopped tracks
    }
  }
}

export function getTrackCapabilities(stream: MediaStream | null): CameraCapabilities {
  const track = stream?.getVideoTracks()[0];
  if (!track || typeof track.getCapabilities !== 'function') {
    return { torch: false, zoom: null, focusMode: false };
  }
  const caps = track.getCapabilities() as MediaTrackCapabilities & {
    torch?: boolean;
    zoom?: { min: number; max: number; step: number };
    focusMode?: string[];
  };
  return {
    torch: Boolean(caps.torch),
    zoom: caps.zoom ? { min: caps.zoom.min, max: caps.zoom.max, step: caps.zoom.step || 0.1 } : null,
    focusMode: Array.isArray(caps.focusMode) && caps.focusMode.length > 0,
  };
}

export async function applyTorch(stream: MediaStream | null, enabled: boolean): Promise<boolean> {
  const track = stream?.getVideoTracks()[0];
  if (!track) return false;
  try {
    await track.applyConstraints({
      advanced: [{ torch: enabled } as MediaTrackConstraintSet],
    });
    return true;
  } catch {
    return false;
  }
}

export async function applyZoom(stream: MediaStream | null, zoom: number): Promise<boolean> {
  const track = stream?.getVideoTracks()[0];
  if (!track) return false;
  try {
    await track.applyConstraints({
      advanced: [{ zoom } as MediaTrackConstraintSet],
    });
    return true;
  } catch {
    return false;
  }
}

export function captureFrameFromVideo(
  video: HTMLVideoElement,
  maxDim = 1600
): HTMLCanvasElement {
  const vw = video.videoWidth || 1280;
  const vh = video.videoHeight || 720;
  const scale = Math.min(1, maxDim / Math.max(vw, vh));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(vw * scale));
  canvas.height = Math.max(1, Math.round(vh * scale));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

export async function loadImageFileToCanvas(
  file: File,
  maxDim = 1600
): Promise<HTMLCanvasElement> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Arquivo inválido. Selecione uma imagem (JPG, PNG ou WebP).');
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error('Imagem muito grande (máximo 15 MB).');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    }
    return canvas;
  } finally {
    bitmap.close();
  }
}

export function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = 0.85): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Falha ao converter captura em imagem.'));
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Detects fast physical USB/Bluetooth barcode readers operating in keyboard-wedge mode.
 */
export function attachKeyboardWedgeListener(
  onCode: (code: string) => void
): () => void {
  let buffer = '';
  let lastKeyAt = 0;

  const handler = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable)
    ) {
      return;
    }

    const now = Date.now();
    if (now - lastKeyAt > 80) {
      buffer = '';
    }
    lastKeyAt = now;

    if (e.key === 'Enter') {
      const cleaned = buffer.trim();
      buffer = '';
      if (cleaned.length >= 6 && cleaned.length <= 128) {
        onCode(cleaned);
      }
      return;
    }

    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      buffer += e.key;
    }
  };

  window.addEventListener('keydown', handler);
  return () => window.removeEventListener('keydown', handler);
}
