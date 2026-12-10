'use client';

import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, Input, Select } from '@/components/ui';
import { apiFetch, HttpClientError } from '@/lib/http/client';
import { useToast } from '@/providers/ToastProvider';

type ResidentType = 'OWNER' | 'TENANT' | 'DEPENDENT' | 'OTHER';
type Person = {
  _id: string;
  apartmentId: string;
  name: string;
  phoneE164?: string;
  email?: string;
  type?: ResidentType;
  whatsappOptIn?: { enabled: boolean };
  whatsappOptInAt?: string;
  notificationResidentIds?: string[];
};
type Apartment = { _id: string; number: string; block?: string };
type Form = {
  apartmentId: string;
  name: string;
  phoneE164: string;
  email: string;
  type: ResidentType;
  optIn: boolean;
  notificationResidentIds: string[];
};
const emptyForm: Form = {
  apartmentId: '', name: '', phoneE164: '', email: '', type: 'OWNER', optIn: false, notificationResidentIds: [],
};

export function PeopleDirectory({ employees }: { employees: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const title = employees ? 'empregado' : 'morador';
  const resource = employees ? 'apartment-employees' : 'residents';
  const editor = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState('');
  const [removing, setRemoving] = useState<Person>();
  const [page, setPage] = useState(1);
  const apartments = useQuery({
    queryKey: ['apartments', 'all'],
    queryFn: () => apiFetch<{ items: Apartment[] }>('/api/apartments'),
  });
  const directory = useQuery({
    queryKey: [resource, 'directory', page],
    queryFn: () => apiFetch<{ items: Person[]; hasMore: boolean }>(`/api/${resource}?page=${page}`),
  });
  const residents = useQuery({
    queryKey: ['residents', 'apartment', form.apartmentId],
    queryFn: () => apiFetch<{ items: Person[] }>(`/api/residents?apartmentId=${form.apartmentId}`),
    enabled: employees && Boolean(form.apartmentId),
  });

  function reportError(error: Error) {
    toast({
      variant: 'error',
      title: 'Não foi possível salvar a alteração',
      description: error instanceof HttpClientError ? error.message : 'Tente novamente.',
    });
  }

  function resetEditor(apartmentId = '') {
    setEditingId('');
    setForm({ ...emptyForm, apartmentId });
  }

  function edit(person: Person) {
    setEditingId(person._id);
    setForm({
      apartmentId: person.apartmentId,
      name: person.name,
      phoneE164: person.phoneE164 ?? '',
      email: person.email ?? '',
      type: person.type ?? 'OWNER',
      optIn: employees
        ? Boolean(person.whatsappOptInAt && person.notificationResidentIds?.length)
        : Boolean(person.whatsappOptIn?.enabled),
      notificationResidentIds: person.notificationResidentIds ?? [],
    });
    editor.current?.querySelector('input')?.focus();
  }

  const save = useMutation({
    mutationFn: () => {
      const { name, apartmentId, phoneE164, email, type, optIn, notificationResidentIds } = form;
      return apiFetch(`/api/${resource}${editingId ? `/${editingId}` : ''}`, {
        method: editingId ? 'PATCH' : 'POST',
        body: JSON.stringify({
          name, apartmentId, phoneE164,
          ...(employees
            ? { whatsappOptIn: optIn, notificationResidentIds }
            : { email, type, ...(editingId ? { whatsappOptInEnabled: optIn } : { whatsappOptIn: { enabled: optIn } }) }),
        }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [resource] });
      if (!employees) qc.invalidateQueries({ queryKey: ['apartment-employees'] });
      toast({ variant: 'success', title: editingId ? 'Cadastro atualizado' : 'Cadastro concluído' });
      resetEditor(form.apartmentId);
    },
    onError: reportError,
  });

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/${resource}/${id}`, { method: 'DELETE' }),
    onSuccess: (_, id) => {
      if (editingId === id) resetEditor();
      if (page > 1 && directory.data?.items.length === 1) setPage(page - 1);
      qc.invalidateQueries({ queryKey: [resource] });
      if (!employees) qc.invalidateQueries({ queryKey: ['apartment-employees'] });
      toast({ variant: 'success', title: 'Cadastro removido' });
      setRemoving(undefined);
    },
    onError: reportError,
  });

  return (
    <>
      <Card>
        <form ref={editor} className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}>
          <h2 className="font-semibold">{editingId ? `Editar ${title}` : `Cadastrar ${title}`}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium">
              <span>Nome completo</span>
              <Input value={form.name} required minLength={2} maxLength={120}
                onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </label>
            <label className="space-y-1 text-sm font-medium">
              <span>Apartamento</span>
              <Select value={form.apartmentId} required onChange={(event) => setForm({
                ...form, apartmentId: event.target.value,
                ...(employees ? { notificationResidentIds: [], optIn: false } : {}),
              })}>
                <option value="">Selecione o apartamento</option>
                {apartments.data?.items.map((apt) => (
                  <option key={apt._id} value={apt._id}>{[apt.block, apt.number].filter(Boolean).join(' - ')}</option>
                ))}
              </Select>
            </label>
            <label className="space-y-1 text-sm font-medium">
              <span>Telefone com código do país</span>
              <Input type="tel" placeholder="+5584999999999" value={form.phoneE164}
                onChange={(event) => setForm({
                  ...form, phoneE164: event.target.value, optIn: event.target.value.trim() ? form.optIn : false,
                })} />
            </label>
            {!employees && (
              <>
                <label className="space-y-1 text-sm font-medium">
                  <span>E-mail</span>
                  <Input type="email" value={form.email}
                    onChange={(event) => setForm({ ...form, email: event.target.value })} />
                </label>
                <label className="space-y-1 text-sm font-medium">
                  <span>Vínculo com a unidade</span>
                  <Select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as ResidentType })}>
                    <option value="OWNER">Proprietário</option>
                    <option value="TENANT">Inquilino</option>
                    <option value="DEPENDENT">Dependente</option>
                    <option value="OTHER">Outro</option>
                  </Select>
                </label>
              </>
            )}
          </div>
          {apartments.isError && <ErrorState title="Erro ao carregar apartamentos" onRetry={() => apartments.refetch()} />}
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input type="checkbox" checked={form.optIn} disabled={!form.phoneE164.trim()}
              onChange={(event) => setForm({ ...form, optIn: event.target.checked })} />
            Autoriza avisos por WhatsApp
          </label>
          {employees && form.optIn && (
            <fieldset className="space-y-1 rounded-lg border border-[var(--border)] px-3 pb-2">
              <legend className="px-1 text-sm font-semibold">Receber avisos de encomendas destes moradores</legend>
              {!form.apartmentId ? <p className="text-sm">Selecione um apartamento.</p>
                : residents.isLoading ? <p className="text-sm">Carregando moradores…</p>
                : residents.isError ? <ErrorState title="Erro ao carregar moradores" onRetry={() => residents.refetch()} />
                : !residents.data?.items.length ? <p className="text-sm">Nenhum morador ativo neste apartamento.</p>
                : residents.data.items.map((resident) => (
                  <label key={resident._id} className="flex min-h-9 items-center gap-2 text-sm">
                    <input type="checkbox" checked={form.notificationResidentIds.includes(resident._id)}
                      onChange={(event) => setForm({
                        ...form,
                        notificationResidentIds: event.target.checked
                          ? [...form.notificationResidentIds, resident._id]
                          : form.notificationResidentIds.filter((id) => id !== resident._id),
                      })} />
                    {resident.name}
                  </label>
                ))}
            </fieldset>
          )}
          <div className="flex gap-2">
            <Button type="submit" loading={save.isPending}
              disabled={!form.apartmentId || form.name.trim().length < 2 ||
                (employees && form.optIn && (!form.notificationResidentIds.length || !residents.isSuccess))}>
              {editingId ? 'Salvar alterações' : 'Cadastrar'}
            </Button>
            {editingId && <Button type="button" variant="outline" disabled={save.isPending} onClick={() => resetEditor()}>Cancelar edição</Button>}
          </div>
        </form>
      </Card>

      {directory.isError ? <ErrorState onRetry={() => directory.refetch()} />
        : directory.isLoading ? <p className="text-sm">Carregando cadastros…</p>
        : !directory.data?.items.length ? <EmptyState title={`Nenhum ${title} cadastrado`} />
        : <div className="space-y-2">
          {directory.data.items.map((person) => {
            const apt = apartments.data?.items.find((item) => item._id === person.apartmentId);
            const aptLabel = apt ? [apt.block, apt.number].filter(Boolean).join(' - ') : 'Unidade indisponível';
            const notices = person.notificationResidentIds?.length ?? 0;
            const whatsapp = employees
              ? (person.whatsappOptInAt && notices ? `Avisos de ${notices} morador${notices === 1 ? '' : 'es'}` : 'WhatsApp desativado')
              : person.whatsappOptIn?.enabled ? 'WhatsApp autorizado' : 'WhatsApp desativado';
            return (
              <Card key={person._id} className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold">{person.name}</p>
                  <p className="text-xs text-[var(--fg-muted)]">{aptLabel} · {person.phoneE164 ?? 'Sem telefone'} · {whatsapp}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={save.isPending} onClick={() => edit(person)}>Editar</Button>
                  <Button size="sm" variant="outline" disabled={save.isPending} onClick={() => setRemoving(person)}>Remover</Button>
                </div>
              </Card>
            );
          })}
        </div>}
      {(page > 1 || directory.data?.hasMore) && (
        <div className="flex items-center gap-2">
          <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</Button>
          <span className="text-sm">Página {page}</span>
          <Button variant="outline" disabled={!directory.data?.hasMore} onClick={() => setPage(page + 1)}>Próxima</Button>
        </div>
      )}
      <ConfirmDialog open={Boolean(removing)} title={`Remover ${title}`}
        description={`${removing?.name ?? ''} sairá do cadastro ativo. As retiradas anteriores serão preservadas.`}
        confirmLabel="Remover" variant="danger" loading={remove.isPending}
        onCancel={() => setRemoving(undefined)} onConfirm={() => { if (removing) remove.mutate(removing._id); }} />
    </>
  );
}
