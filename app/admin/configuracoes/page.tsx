'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { Button, Card, Input } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';

interface Settings {
  condominiumName: string;
  timezone: string;
  allowThirdPartyPickup: boolean;
  requireThirdPartyEvidence: boolean;
  whatsappNotificationsEnabled: boolean;
}

export default function ConfiguracoesPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => apiFetch<Settings>('/api/admin/settings'),
  });

  const [form, setForm] = useState<Settings>({
    condominiumName: '',
    timezone: 'America/Fortaleza',
    allowThirdPartyPickup: true,
    requireThirdPartyEvidence: true,
    whatsappNotificationsEnabled: true,
  });

  useEffect(() => {
    if (data) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setForm({
        condominiumName: data.condominiumName,
        timezone: data.timezone,
        allowThirdPartyPickup: data.allowThirdPartyPickup,
        requireThirdPartyEvidence: data.requireThirdPartyEvidence,
        whatsappNotificationsEnabled: data.whatsappNotificationsEnabled,
      });
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(form),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-settings'] });
      toast({ variant: 'success', title: 'Configurações salvas' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Erro ao salvar',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    },
  });

  return (
    <div className="space-y-6 max-w-xl">
      <h1 className="text-2xl font-bold">Configurações do Condomínio</h1>
      <Card className="space-y-4">
        <div className="space-y-1">
          <label className="text-sm font-medium">Nome do condomínio</label>
          <Input
            value={form.condominiumName}
            onChange={(e) => setForm({ ...form, condominiumName: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium">Fuso horário</label>
          <Input
            value={form.timezone}
            onChange={(e) => setForm({ ...form, timezone: e.target.value })}
          />
        </div>
        <label className="flex items-center gap-2 text-sm min-h-[44px]">
          <input
            type="checkbox"
            checked={form.allowThirdPartyPickup}
            onChange={(e) => setForm({ ...form, allowThirdPartyPickup: e.target.checked })}
          />
          Permitir retirada por terceiros autorizados
        </label>
        <label className="flex items-center gap-2 text-sm min-h-[44px]">
          <input
            type="checkbox"
            checked={form.whatsappNotificationsEnabled}
            onChange={(e) =>
              setForm({ ...form, whatsappNotificationsEnabled: e.target.checked })
            }
          />
          Habilitar notificações automáticas WhatsApp
        </label>
        <Button
          onClick={() => saveMutation.mutate()}
          loading={saveMutation.isPending}
          loadingText="Salvando..."
        >
          Salvar configurações
        </Button>
      </Card>
    </div>
  );
}
