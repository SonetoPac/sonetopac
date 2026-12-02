'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { Button, Card, Input, Select, Textarea } from '@/components/ui';
import { useToast } from '@/providers/ToastProvider';

interface Apartment {
  _id: string;
  block: string;
  number: string;
}

interface Resident {
  _id: string;
  name: string;
}

interface StorageLocation {
  _id: string;
  code: string;
}

export default function ReceberPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useToast();

  const [apartmentId, setApartmentId] = useState('');
  const [residentId, setResidentId] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [storageLocationId, setStorageLocationId] = useState('');
  const [carrier, setCarrier] = useState('');
  const [trackingCode, setTrackingCode] = useState('');
  const [notes, setNotes] = useState('');
  const [photoIds, setPhotoIds] = useState<string[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const apts = useQuery({
    queryKey: ['apartments'],
    queryFn: () => apiFetch<{ items: Apartment[] }>('/api/apartments'),
  });

  const residents = useQuery({
    queryKey: ['residents', apartmentId],
    enabled: Boolean(apartmentId),
    queryFn: () =>
      apiFetch<{ items: Resident[] }>(`/api/residents?apartmentId=${encodeURIComponent(apartmentId)}`),
  });

  const locations = useQuery({
    queryKey: ['storage-locations'],
    queryFn: () => apiFetch<{ items: StorageLocation[] }>('/api/storage-locations'),
  });

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const mimeType =
        file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg';
      const auth = await apiFetch<{
        assetId: string;
        uploadUrl: string;
        headers: Record<string, string>;
      }>('/api/uploads/authorize', {
        method: 'POST',
        body: JSON.stringify({
          purpose: 'PACKAGE_PHOTO',
          mimeType,
          bytes: file.size,
        }),
      });

      const putRes = await fetch(auth.uploadUrl, {
        method: 'PUT',
        headers: auth.headers,
        body: file,
      });
      if (!putRes.ok) throw new Error('Falha no upload da foto');

      await apiFetch('/api/uploads/complete', {
        method: 'POST',
        body: JSON.stringify({ assetId: auth.assetId }),
      });

      setPhotoIds((prev) => [...prev, auth.assetId]);
      setPreviews((prev) => [...prev, URL.createObjectURL(file)]);
      toast({ variant: 'success', title: 'Foto verificada e anexada' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro na foto',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!apartmentId || !recipientName || photoIds.length === 0) {
      toast({ variant: 'warning', title: 'Preencha apartamento, destinatário e ao menos 1 foto.' });
      return;
    }
    setSubmitting(true);
    try {
      const created = await apiFetch<{ id: string; protocol: string }>('/api/packages', {
        method: 'POST',
        idempotencyKey,
        body: JSON.stringify({
          apartmentId,
          residentId: residentId || undefined,
          recipientName,
          photoIds,
          storageLocationId: storageLocationId || undefined,
          carrier: carrier || undefined,
          trackingCode: trackingCode || undefined,
          notes: notes || undefined,
        }),
      });
      qc.invalidateQueries({ queryKey: ['packages'] });
      toast({
        variant: 'success',
        title: `Encomenda registrada: ${created.protocol}`,
      });
      router.push(`/pacotes/${created.id}`);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Erro ao registrar encomenda',
        description: err instanceof HttpClientError ? err.message : 'Tente novamente.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Nova Encomenda</h1>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Card className="space-y-3">
          <div className="space-y-1">
            <label className="text-sm font-medium">Apartamento *</label>
            <Select
              value={apartmentId}
              onChange={(e) => {
                setApartmentId(e.target.value);
                setResidentId('');
              }}
              required
            >
              <option value="">Selecione o apartamento</option>
              {apts.data?.items.map((a) => (
                <option key={a._id} value={a._id}>
                  {a.block ? `${a.block} - ` : ''}
                  {a.number}
                </option>
              ))}
            </Select>
          </div>

          {apartmentId && residents.data?.items.length ? (
            <div className="space-y-1">
              <label className="text-sm font-medium">Morador cadastrado (opcional)</label>
              <Select
                value={residentId}
                onChange={(e) => {
                  const id = e.target.value;
                  setResidentId(id);
                  const found = residents.data?.items.find((r) => r._id === id);
                  if (found) setRecipientName(found.name);
                }}
              >
                <option value="">Destinatário avulso (digitar abaixo)</option>
                {residents.data.items.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}

          <div className="space-y-1">
            <label className="text-sm font-medium">Nome do destinatário *</label>
            <Input
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="Nome na etiqueta"
              required
            />
          </div>

          <div className="space-y-1">
            <label className="text-sm font-medium">Local físico de armazenamento</label>
            <Select
              value={storageLocationId}
              onChange={(e) => setStorageLocationId(e.target.value)}
            >
              <option value="">Sem localização definida</option>
              {locations.data?.items.map((l) => (
                <option key={l._id} value={l._id}>
                  {l.code}
                </option>
              ))}
            </Select>
          </div>
        </Card>

        <Card className="space-y-3">
          <p className="text-sm font-semibold">Foto da encomenda *</p>
          <div className="flex flex-wrap gap-2">
            <label className="min-h-[44px] px-4 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
              <Camera className="h-4 w-4" />
              {uploading ? 'Enviando...' : 'Câmera'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                className="hidden"
                onChange={handleFileChange}
                disabled={uploading}
              />
            </label>
            <label className="min-h-[44px] px-4 rounded-xl border border-[var(--border)] inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
              <ImagePlus className="h-4 w-4" />
              Galeria
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleFileChange}
                disabled={uploading}
              />
            </label>
          </div>
          {previews.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {previews.map((src, i) => (
                <div key={i} className="relative rounded-xl overflow-hidden border border-[var(--border)]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={`Prévia ${i + 1}`} className="h-24 w-full object-cover" />
                  <button
                    type="button"
                    aria-label="Remover foto"
                    onClick={() => {
                      setPreviews((p) => p.filter((_, idx) => idx !== i));
                      setPhotoIds((p) => p.filter((_, idx) => idx !== i));
                    }}
                    className="absolute top-1 right-1 bg-black/70 text-white rounded-full p-1"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3">
          <Input
            placeholder="Transportadora (opcional)"
            value={carrier}
            onChange={(e) => setCarrier(e.target.value)}
          />
          <Input
            placeholder="Código de rastreamento (opcional)"
            value={trackingCode}
            onChange={(e) => setTrackingCode(e.target.value)}
          />
          <Textarea
            placeholder="Observações ou avaria (opcional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Card>

        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={submitting || uploading || photoIds.length === 0}
        >
          {submitting ? 'Registrando...' : 'Confirmar recebimento'}
        </Button>
      </form>
    </div>
  );
}
