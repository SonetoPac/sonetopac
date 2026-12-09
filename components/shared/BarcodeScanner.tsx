'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ScanBarcode, X } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import {
  mapCameraError,
  startCameraStream,
  stopCameraStream,
} from '@/lib/smart-labels/camera';
import { startContinuousVideoScan } from '@/lib/smart-labels/barcode';

export function BarcodeScanner({ onDetected }: { onDetected: (code: string) => void }) {
  const [manual, setManual] = useState('');
  const [scanning, setScanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const controlRef = useRef<{ stop: () => void } | null>(null);

  const stopScan = useCallback(() => {
    controlRef.current?.stop();
    controlRef.current = null;
    stopCameraStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScanning(false);
  }, []);

  useEffect(() => {
    return () => stopScan();
  }, [stopScan]);

  async function startCameraScan() {
    setErrorMsg(null);
    setScanning(true);
    try {
      const stream = await startCameraStream();
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        controlRef.current = await startContinuousVideoScan(
          videoRef.current,
          undefined,
          (scanned) => {
            onDetected(scanned.rawValue);
            stopScan();
          }
        );
      }
    } catch (err) {
      stopScan();
      setErrorMsg(mapCameraError(err).message);
    }
  }

  function handleAction() {
    const clean = manual.trim();
    if (clean.length >= 3) {
      onDetected(clean);
      setManual('');
      return;
    }
    if (scanning) {
      stopScan();
    } else {
      void startCameraScan();
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          placeholder="Código de barras ou rastreamento"
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAction();
            }
          }}
        />
        <Button type="button" variant="outline" onClick={handleAction}>
          {scanning ? (
            <>
              <X className="h-4 w-4" />
              Fechar
            </>
          ) : manual.trim().length >= 3 ? (
            <>
              <ScanBarcode className="h-4 w-4" />
              Aplicar
            </>
          ) : (
            <>
              <Camera className="h-4 w-4" />
              Ler
            </>
          )}
        </Button>
      </div>

      {errorMsg && <p className="text-xs text-[var(--danger)]">{errorMsg}</p>}

      <div className={scanning ? 'relative rounded-lg overflow-hidden bg-black' : 'hidden'}>
        <video ref={videoRef} className="w-full max-h-52 object-cover" playsInline muted />
        <div className="pointer-events-none absolute inset-3 border-2 border-dashed border-white/70 rounded flex items-end justify-center pb-1.5">
          <span className="text-[11px] bg-black/60 text-white px-2 py-0.5 rounded">
            Aponte para o código de barras ou QR Code
          </span>
        </div>
      </div>
    </div>
  );
}
