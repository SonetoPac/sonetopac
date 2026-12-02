import { AppError } from '@/lib/errors';

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get('origin');
  if (!origin) return;
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!host) return;
  try {
    const originHost = new URL(origin).host;
    if (originHost !== host) {
      throw new AppError('FORBIDDEN', 'Origem da requisição não autorizada.');
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('FORBIDDEN', 'Cabeçalho Origin inválido.');
  }
}
