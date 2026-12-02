import { NextResponse } from 'next/server';
import type { Firestore } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase/admin';
import { getFirebaseUser } from '@/lib/firebase/auth-helper';
import { checkRateLimit } from '@/lib/rate-limit';

export const ROOT_ADMIN_EMAILS = [
  'ansarisaifuddin732@gmail.com',
  'kisandeveloper2@gmail.com',
] as const;

export function getAdminEmails(): string[] {
  const fromServerEnv = process.env.ADMIN_EMAILS
    ? process.env.ADMIN_EMAILS.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
    : [];
  const fromPublicEnv = process.env.NEXT_PUBLIC_ADMIN_EMAILS
    ? process.env.NEXT_PUBLIC_ADMIN_EMAILS.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
    : [];
  return Array.from(new Set([...ROOT_ADMIN_EMAILS, ...fromServerEnv, ...fromPublicEnv]));
}

export function isRootAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const norm = email.trim().toLowerCase();
  return (ROOT_ADMIN_EMAILS as readonly string[]).includes(norm);
}

export function isPlatformAdmin(
  email?: string | null,
  role?: string | null
): boolean {
  if (role === 'admin' || role === 'superadmin') return true;
  if (email && getAdminEmails().includes(email.trim().toLowerCase())) return true;
  return false;
}

export function adminJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

function extractClientIp(request: Request): string {
  const xff = request.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return 'unknown';
}

export function verifyAdminOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const requestHost = (
      request.headers.get('host') ||
      new URL(request.url).host
    ).toLowerCase();
    return Boolean(originHost && requestHost && originHost === requestHost);
  } catch {
    return false;
  }
}

export type RequireAdminResult =
  | {
      ok: true;
      admin: { uid: string; email: string; role: string; ip: string };
      db: Firestore;
    }
  | {
      ok: false;
      response: NextResponse;
    };

export async function requirePlatformAdmin(
  request: Request,
  options?: { isMutation?: boolean }
): Promise<RequireAdminResult> {
  const isMutation = Boolean(options?.isMutation);
  const ip = extractClientIp(request);

  const rl = checkRateLimit(`admin:${ip}:${isMutation ? 'write' : 'read'}`, {
    limit: isMutation ? 20 : 60,
    windowMs: 60_000,
  });

  if (!rl.success) {
    return {
      ok: false,
      response: adminJson(
        { error: 'Too many admin requests. Please slow down.' },
        429
      ),
    };
  }

  if (isMutation && !verifyAdminOrigin(request)) {
    return {
      ok: false,
      response: adminJson({ error: 'Forbidden: Cross-site request blocked' }, 403),
    };
  }

  const user = await getFirebaseUser(request as any);
  if (!user) {
    return {
      ok: false,
      response: adminJson({ error: 'Unauthorized' }, 401),
    };
  }

  const db = getAdminDb();
  const userDoc = await db.collection('users').doc(user.uid).get();
  const profile = userDoc.exists ? userDoc.data() : null;
  const resolvedEmail = (user.email || profile?.email || '').trim().toLowerCase();
  const resolvedRole = profile?.role || null;

  if (!isPlatformAdmin(resolvedEmail, resolvedRole)) {
    return {
      ok: false,
      response: adminJson(
        { error: 'Forbidden: Platform Admin access required' },
        403
      ),
    };
  }

  return {
    ok: true,
    admin: {
      uid: user.uid,
      email: resolvedEmail,
      role: resolvedRole || 'admin',
      ip,
    },
    db,
  };
}

export function logAdminAction(
  db: Firestore,
  entry: {
    admin_uid: string;
    admin_email: string;
    action: string;
    target_id: string;
    details?: Record<string, unknown>;
    ip: string;
  }
): void {
  try {
    const col = db.collection('admin_audit_logs');
    void col
      .add({
        ...entry,
        created_at: new Date().toISOString(),
      })
      .catch(() => {});
  } catch {
    // Non-blocking audit log
  }
}
