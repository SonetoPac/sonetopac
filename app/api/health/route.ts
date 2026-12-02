import { jsonSuccess } from '@/lib/http/response';

export async function GET() {
  return jsonSuccess({
    status: 'ok',
    service: 'sonetopac',
    timestamp: new Date().toISOString(),
  });
}
