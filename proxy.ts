import { NextResponse, type NextRequest } from 'next/server';

const PUBLIC_PATHS = ['/login', '/reset-password', '/offline', '/api/health', '/api/auth/login', '/api/auth/reset-password/request', '/api/auth/reset-password/confirm', '/api/webhooks/whatsapp'];
const PICKUP_PAGE = '/retirada';
const PICKUP_TOKEN = /^[a-f0-9]{24}\.[A-Za-z0-9_-]{43}$/;
const LEGACY_PACKAGE_PROTOCOL = /^SP-\d{4}-\d+$/;

export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  if (
    (request.method === 'GET' || request.method === 'HEAD') &&
    pathname !== PICKUP_PAGE &&
    !pathname.startsWith('/api/') &&
    !pathname.startsWith('/_next/')
  ) {
    const token = searchParams.get('token');
    const signedPickup = token && PICKUP_TOKEN.test(token);
    const legacyPickup = LEGACY_PACKAGE_PROTOCOL.test(searchParams.get('protocolo') ?? '');

    // The approved WhatsApp button can retain a fixed path from before the public page existed.
    if (signedPickup || legacyPickup) {
      const pickupUrl = new URL(PICKUP_PAGE, request.url);
      if (signedPickup) pickupUrl.searchParams.set('token', token);
      return NextResponse.redirect(pickupUrl, {
        headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
      });
    }
  }

  const response = NextResponse.next();

  // Security headers
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net; worker-src 'self' blob:; connect-src 'self' blob: data: https://cdn.jsdelivr.net https://tessdata.projectnaptha.com; frame-ancestors 'none';"
  );

  const isPublic =
    pathname === '/privacidade' ||
    pathname === PICKUP_PAGE ||
    PUBLIC_PATHS.some((p) => pathname.startsWith(p)) ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/icons') ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/sw.js' ||
    pathname === '/favicon.ico';

  if (pathname === PICKUP_PAGE) {
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('Referrer-Policy', 'no-referrer');
  }

  if (!isPublic && !pathname.startsWith('/api/')) {
    const hasSessionCookie = Boolean(request.cookies.get('sonetopac_session')?.value);
    if (!hasSessionCookie) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
