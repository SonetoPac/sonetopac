'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { Button, Card, Textarea } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';
import { PeopleDirectory } from './PeopleDirectory';

export default function MoradoresPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [employees, setEmployees] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [previewResult, setPreviewResult] = useState<{
    total: number;
    validCount: number;
    errorCount: number;
    errors: Array<{ row: number; message: string }>;
  } | null>(null);

  function parseCsvRows() {
    return csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [number = '', rName = '', phone = '', opt = 'false'] = line
          .split(',')
          .map((c) => c.trim());
        return {
          block: '',
          number,
          name: rName,
          phoneE164: phone,
          whatsappOptIn: opt.toLowerCase() === 'true' || opt === '1',
        };
      });
  }

  async function handleImport(mode: 'preview' | 'commit') {
    try {
      const rows = parseCsvRows();
      const res = await apiFetch<{
        total?: number;
        validCount?: number;
        errorCount?: number;
        createdCount?: number;
        errors: Array<{ row: number; message: string }>;
      }>('/api/residents/import', {
        method: 'POST',
        body: JSON.stringify({ mode, rows }),
      });
      if (mode === 'preview') {
        setPreviewResult({
          total: res.total ?? rows.length,
          validCount: res.validCount ?? 0,
          errorCount: res.errorCount ?? res.errors.length,
          errors: res.errors,
        });
      } else {
        setCsvText('');
        setPreviewResult(null);
        qc.invalidateQueries({ queryKey: ['residents'] });
        qc.invalidateQueries({ queryKey: ['apartments'] });
        toast({ variant: 'success', title: `${res.createdCount ?? 0} moradores importados` });
      }
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro na importação',
        description: err instanceof HttpClientError ? err.message : 'Verifique o CSV.',
      });
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Moradores e empregados</h1>
      <div className="flex gap-2" aria-label="Tipo de cadastro">
        <Button variant={employees ? 'outline' : 'primary'} aria-pressed={!employees} onClick={() => setEmployees(false)}>
          Moradores
        </Button>
        <Button variant={employees ? 'primary' : 'outline'} aria-pressed={employees} onClick={() => setEmployees(true)}>
          Empregados
        </Button>
      </div>
      <PeopleDirectory key={employees ? 'employees' : 'residents'} employees={employees} />
      {!employees && (
        <Card className="space-y-3">
          <h2 className="font-semibold">Importação em massa (CSV: numero,nome,telefoneE164,optIn)</h2>
          <Textarea
            placeholder="101,Maria Silva,+5585999991111,true"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
          />
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => handleImport('preview')} disabled={!csvText.trim()}>
              Pré-visualizar
            </Button>
            {previewResult && previewResult.validCount > 0 && (
              <Button onClick={() => handleImport('commit')}>
                Confirmar importação ({previewResult.validCount} válidos)
              </Button>
            )}
          </div>
          {previewResult && (
            <div className="text-xs space-y-1">
              <p>
                Total: {previewResult.total} • Válidos: {previewResult.validCount} • Erros:{' '}
                {previewResult.errorCount}
              </p>
              {previewResult.errors.map((err) => (
                <p key={err.row} className="text-[var(--error)]">
                  Linha {err.row}: {err.message}
                </p>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
