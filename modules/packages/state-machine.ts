import { AppError } from '@/lib/errors';

export type Role = 'ADMIN' | 'CONCIERGE';

export type PackageStatus =
  | 'RECEIVED'
  | 'AWAITING_PICKUP'
  | 'DELIVERED'
  | 'INCIDENT'
  | 'RETURNED'
  | 'CANCELLED';

const TRANSITIONS: Record<PackageStatus, PackageStatus[]> = {
  RECEIVED: ['AWAITING_PICKUP', 'INCIDENT'],
  AWAITING_PICKUP: ['DELIVERED', 'INCIDENT', 'RETURNED', 'CANCELLED'],
  INCIDENT: ['AWAITING_PICKUP', 'RETURNED', 'CANCELLED'],
  DELIVERED: [],
  RETURNED: [],
  CANCELLED: [],
};

export function assertPackageTransition(
  from: PackageStatus,
  to: PackageStatus,
  actorRole: Role
): void {
  const allowed = TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new AppError(
      'CONFLICT',
      `Transição de estado não permitida: ${from} -> ${to}.`
    );
  }
  if (to === 'CANCELLED' && actorRole !== 'ADMIN') {
    throw new AppError('FORBIDDEN', 'Apenas administradores podem cancelar encomendas.');
  }
}

export function isTerminalStatus(status: PackageStatus): boolean {
  return status === 'DELIVERED' || status === 'RETURNED' || status === 'CANCELLED';
}
