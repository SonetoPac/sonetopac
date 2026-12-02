'use client';

import { useState } from 'react';
import { ScanBarcode } from 'lucide-react';
import { Button, Input } from '@/components/ui';

export function BarcodeScanner({ onDetected }: { onDetected: (code: string) => void }) {
  const [manual, setManual] = useState('');

  function handleManualSubmit() {
    const clean = manual.trim();
    if (clean.length >= 3) {
      onDetected(clean);
      setManual('');
    }
  }

  return (
    <div className="flex gap-2">
      <Input
        placeholder="Código de barras ou rastreamento"
        value={manual}
        onChange={(e) => setManual(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            handleManualSubmit();
          }
        }}
      />
      <Button type="button" variant="outline" onClick={handleManualSubmit}>
        <ScanBarcode className="h-4 w-4" />
        Ler
      </Button>
    </div>
  );
}
