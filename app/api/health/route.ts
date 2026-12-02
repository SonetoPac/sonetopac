import { jsonSuccess } from '@/lib/http/response';

export async function GET() {
  return jsonSuccess({
    status: 'ok',
    service: 'sonetopac',
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local',
    timestamp: new Date().toISOString(),
  });
}
