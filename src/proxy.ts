import { NextRequest, NextResponse } from 'next/server';
import { detectAttackPayload } from '@/lib/security/sanitize';

const PUBLIC_PATHS = [
  '/',
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/contact',
  '/pricing',
  '/features',
  '/docs',
  '/about',
  '/privacy',
  '/terms',
  '/opengraph-image',
  '/sitemap.xml',
  '/robots.txt',
  '/manifest.webmanifest',
  '/join',
];

const PUBLIC_API_PATHS = [
  '/api/whatsapp/webhook',
  '/api/billing/razorpay/webhook',
  '/api/whatsapp/auth',
  '/api/auth/session',
  '/api/invitations',
  '/api/contact',
];

const STATIC_EXT_RE = /\.(?:ico|png|jpg|jpeg|gif|svg|webp|woff2?|ttf|eot|css|js|map|txt|xml|json)$/i;

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  // 1. Edge WAF: Block SQL Injection, XSS, Path Traversal & Null-Byte attacks on ALL routes
  const wafCheck = detectAttackPayload(`${pathname}${search}`);
  if (wafCheck.blocked) {
    console.warn('[Edge WAF] Blocked suspicious request', {
      rule: wafCheck.rule,
      pathname,
    });
    return NextResponse.json(
      { error: 'Request blocked by security firewall.' },
      { status: 400 }
    );
  }

  // 2. Allow Next.js internals & static assets (NEVER bypass auth on /api/* via a dot in path!)
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    pathname.startsWith('/techmine') ||
    pathname.startsWith('/icon') ||
    (!pathname.startsWith('/api/') && STATIC_EXT_RE.test(pathname))
  ) {
    return NextResponse.next();
  }

  // 3. Allow public pages
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/') || pathname.startsWith(p + '?'))) {
    return NextResponse.next();
  }

  // 4. Allow strictly whitelisted public API paths (webhooks verify HMAC signatures internally)
  if (PUBLIC_API_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'))) {
    return NextResponse.next();
  }

  // 5. Authenticate via session cookie, Authorization Bearer, or X-API-Key header
  const sessionCookie = req.cookies.get('__session')?.value;
  const authHeader = req.headers.get('authorization');
  const hasBearer = Boolean(authHeader && authHeader.trim().length > 0);
  const hasApiKeyHeader = Boolean(req.headers.get('x-api-key')?.trim());

  if (!sessionCookie && !hasBearer && !hasApiKeyHeader) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.redirect(new URL('/login', req.url));
  }

  // Forward pathname to server components & APIs
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-pathname', pathname);
  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const middleware = proxy;

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/inbox/:path*',
    '/contacts/:path*',
    '/broadcasts/:path*',
    '/automations/:path*',
    '/settings/:path*',
    '/SAIF-ANSARI-ADMIN/:path*',
    '/billing/:path*',
    '/pipelines/:path*',
    '/notifications/:path*',
    '/keyword-flows/:path*',
    '/developer/:path*',
    '/profile/:path*',
    '/api/account/:path*',
    '/api/admin/:path*',
    '/api/ai/:path*',
    '/api/automations/:path*',
    '/api/billing/:path*',
    '/api/chatbot/:path*',
    '/api/contacts/:path*',
    '/api/dashboard/:path*',
    '/api/flows/:path*',
    '/api/inbox/:path*',
    '/api/keyword-flows/:path*',
    '/api/quick-replies/:path*',
    '/api/storage/:path*',
    '/api/v1/:path*',
    '/api/whatsapp/baileys/:path*',
    '/api/whatsapp/coexistence/:path*',
    '/api/whatsapp/config/:path*',
    '/api/whatsapp/send/:path*',
    '/api/whatsapp/templates/:path*',
    '/api/whatsapp/broadcast/:path*',
    '/api/whatsapp/media/:path*',
  ],
};
