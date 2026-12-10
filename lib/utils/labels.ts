export type BadgeVariant = 'neutral' | 'success' | 'warning' | 'error' | 'info';

export const PACKAGE_STATUS_META: Record<string, { label: string; variant: BadgeVariant }> = {
  RECEIVED: { label: 'Recebida', variant: 'info' },
  AWAITING_PICKUP: { label: 'Aguardando retirada', variant: 'warning' },
  DELIVERED: { label: 'Entregue', variant: 'success' },
  INCIDENT: { label: 'Ocorrência', variant: 'error' },
  RETURNED: { label: 'Devolvida', variant: 'neutral' },
  CANCELLED: { label: 'Cancelada', variant: 'neutral' },
};

export const NOTIFICATION_STATUS_META: Record<string, { label: string; variant: BadgeVariant }> = {
  PENDING: { label: 'Pendente', variant: 'warning' },
  PROCESSING: { label: 'Processando', variant: 'info' },
  ACCEPTED: { label: 'Aceita pelo WhatsApp', variant: 'success' },
  SENT: { label: 'Enviada', variant: 'success' },
  DELIVERED: { label: 'Entregue no celular', variant: 'success' },
  READ: { label: 'Lida', variant: 'success' },
  FAILED: { label: 'Falhou', variant: 'error' },
  UNKNOWN: { label: 'Indeterminada', variant: 'warning' },
  SKIPPED: { label: 'Ignorada', variant: 'neutral' },
  CANCELLED: { label: 'Cancelada', variant: 'neutral' },
};

export const EVENT_TYPE_LABELS: Record<string, string> = {
  PACKAGE_RECEIVED: 'Encomenda recebida na portaria',
  PACKAGE_METADATA_UPDATED: 'Dados da encomenda atualizados',
  PACKAGE_RELOCATED: 'Localização física alterada',
  PACKAGE_DELIVERED: 'Retirada confirmada',
  PACKAGE_INCIDENT_OPENED: 'Ocorrência registrada',
  PACKAGE_INCIDENT_RESOLVED: 'Ocorrência resolvida',
  PACKAGE_RETURNED: 'Encomenda devolvida',
  PACKAGE_CANCELLED: 'Registro cancelado',
};

export const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Administrador',
  CONCIERGE: 'Porteiro',
};

export const RECEIVER_TYPE_LABELS: Record<string, string> = {
  RECIPIENT: 'Próprio destinatário',
  RESIDENT: 'Outro morador da unidade',
  EMPLOYEE: 'Empregado da unidade',
  AUTHORIZED_THIRD_PARTY: 'Terceiro autorizado',
};

export function getPackageStatusMeta(status: string) {
  return PACKAGE_STATUS_META[status] ?? { label: status, variant: 'neutral' as BadgeVariant };
}

export function getNotificationStatusMeta(status: string) {
  return NOTIFICATION_STATUS_META[status] ?? { label: status, variant: 'neutral' as BadgeVariant };
}

export function getNotificationErrorMessage(code?: string, fallback?: string) {
  switch (code) {
    case 'META_131037':
      return 'A Meta exige a aprovação do nome de exibição do número remetente (131037).';
    case 'META_131042':
      return 'A Meta recusou a entrega por um problema de cobrança na conta de WhatsApp Business (131042).';
    case 'META_190':
      return 'A credencial do WhatsApp expirou ou foi revogada (190).';
    default:
      return fallback;
  }
}

export function formatDateBR(iso: string | Date): string {
  return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Fortaleza' });
}

export function formatRelativeTimeBR(iso: string | Date): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60_000));
  if (mins < 1) return 'Agora mesmo';
  if (mins < 60) return `Há ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Há ${hours}h`;
  const days = Math.floor(hours / 24);
  return `Há ${days} dia${days > 1 ? 's' : ''}`;
}
