import { jsonError, jsonSuccess } from '@/lib/http/response';
import { createCorrelationId } from '@/lib/logger';
import { assertSameOrigin } from '@/lib/security/csrf';
import { removeApartmentEmployee, saveApartmentEmployee } from '@/modules/apartment-employees/service';
import { requireAdmin } from '@/modules/auth/session';

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const requestId = createCorrelationId();
  try {
    assertSameOrigin(request);
    const auth = await requireAdmin();
    const { id } = await params;
    return jsonSuccess(await saveApartmentEmployee(auth, await request.json(), requestId, id), 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const requestId = createCorrelationId();
  try {
    assertSameOrigin(request);
    const auth = await requireAdmin();
    const { id } = await params;
    await removeApartmentEmployee(auth, id, requestId);
    return jsonSuccess({ id }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId);
  }
}
