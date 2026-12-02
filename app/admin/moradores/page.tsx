'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { Button, Card, Input, Select, Badge, EmptyState, Textarea } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';

interface Resident {
  _id: string;
  apartmentId: string;
  name: string;
  phoneE164?: string;
  status: string;
  whatsappOptIn?: { enabled: boolean };
}

interface Apartment {
  _id: string;
  block: string;
  number: string;
}

export default function MoradoresPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [apartmentId, setApartmentId] = useState('');
  const [name, setName] = useState('');
  const [phoneE164, setPhoneE164] = useState('');
  const [optIn, setOptIn] = useState(false);

  const [csvText, setCsvText] = useState('');
  const [previewResult, setPreviewResult] = useState<{
    total: number;
    validCount: number;
    errorCount: number;
    errors: Array<{ row: number; message: string }>;
  } | null>(null);

  const aptsQuery = useQuery({
    queryKey: ['apartments', 'all'],
    queryFn: () => apiFetch<{ items: Apartment[] }>('/api/apartments'),
  });

  const residentsQuery = useQuery({
    queryKey: ['residents', 'all'],
    queryFn: () => apiFetch<{ items: Resident[] }>('/api/residents'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/residents', {
        method: 'POST',
        body: JSON.stringify({
          apartmentId,
          name,
          phoneE164,
          whatsappOptIn: { enabled: optIn, origin: 'ADMIN_UI', termVersion: 'v1' },
        }),
      }),
    onSuccess: () => {
      setName('');
      setPhoneE164('');
      setOptIn(false);
      qc.invalidateQueries({ queryKey: ['residents'] });
      toast({ variant: 'success', title: 'Morador cadastrado' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Erro ao cadastrar',
        description: err instanceof HttpClientError ? err.message : 'Verifique os dados.',
      });
    },
  });

  const toggleOptInMutation = useMutation({
    mutationFn: (r: Resident) =>
      apiFetch(`/api/residents/${r._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ whatsappOptInEnabled: !r.whatsappOptIn?.enabled }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['residents'] });
      toast({ variant: 'success', title: 'Opt-in atualizado' });
    },
  });

  function parseCsvRows() {
    return csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [block = '', number = '', rName = '', phone = '', opt = 'false'] = line
          .split(',')
          .map((c) => c.trim());
        return {
          block,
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
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Moradores e Opt-in WhatsApp</h1>

      <Card className="space-y-3">
        <h2 className="font-semibold">Novo morador</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Select value={apartmentId} onChange={(e) => setApartmentId(e.target.value)}>
            <option value="">Selecione o apartamento</option>
            {aptsQuery.data?.items.map((a) => (
              <option key={a._id} value={a._id}>
                {a.block ? `${a.block} - ` : ''}
                {a.number}
              </option>
            ))}
          </Select>
          <Input placeholder="Nome completo" value={name} onChange={(e) => setName(e.target.value)} />
          <Input
            placeholder="Telefone E.164 (+5585999999999)"
            value={phoneE164}
            onChange={(e) => setPhoneE164(e.target.value)}
          />
          <label className="flex items-center gap-2 text-sm min-h-[44px]">
            <input type="checkbox" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} />
            Autoriza WhatsApp
          </label>
        </div>
        <Button
          onClick={() => createMutation.mutate()}
          disabled={!apartmentId || !name || createMutation.isPending}
        >
          Cadastrar morador
        </Button>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">Importação em massa (CSV: bloco,numero,nome,telefoneE164,optIn)</h2>
        <Textarea
          placeholder="A,101,Maria Silva,+5585999991111,true"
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

      {!residentsQuery.data?.items.length ? (
        <EmptyState title="Nenhum morador cadastrado" />
      ) : (
        <div className="space-y-2">
          {residentsQuery.data.items.map((r) => (
            <Card key={r._id} className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold">{r.name}</p>
                <p className="text-xs text-[var(--fg-muted)]">{r.phoneE164 ?? 'Sem telefone'}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={r.whatsappOptIn?.enabled ? 'success' : 'neutral'}>
                  {r.whatsappOptIn?.enabled ? 'WhatsApp Ativo' : 'Sem Opt-in'}
                </Badge>
                <Button size="sm" variant="outline" onClick={() => toggleOptInMutation.mutate(r)}>
                  {r.whatsappOptIn?.enabled ? 'Revogar Opt-in' : 'Ativar Opt-in'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
