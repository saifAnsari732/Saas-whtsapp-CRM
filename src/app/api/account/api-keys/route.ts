// ============================================================
// /api/account/api-keys — Firebase Firestore backed
//
//   GET  — list this account's API keys (safe columns only, never hash).
//   POST — mint a new API key (plaintext returned ONCE).
// ============================================================

import { NextResponse } from 'next/server';
import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin';
import {
  getCurrentAccount,
  requireRole,
  toErrorResponse,
} from '@/lib/auth/account';
import { generateApiKey } from '@/lib/api-keys/keys';
import { normalizeScopes } from '@/lib/api-keys/scopes';
import {
  checkRateLimit,
  rateLimitResponse,
  RATE_LIMITS,
} from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const MAX_NAME_LEN = 80;
const MAX_EXPIRY_DAYS = 365;

export async function GET(request: Request) {
  try {
    const ctx = await getCurrentAccount(request);
    const db = getAdminDb();

    const snap = await db
      .collection('api_keys')
      .where('account_id', '==', ctx.accountId)
      .get();

    const keys = snap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        name: d.name || 'API Key',
        key_prefix: d.key_prefix || 'wacrm_live_****',
        scopes: Array.isArray(d.scopes) ? d.scopes : [],
        allowed_ips: Array.isArray(d.allowed_ips) ? d.allowed_ips : [],
        last_used_at: d.last_used_at ?? null,
        expires_at: d.expires_at ?? null,
        revoked_at: d.revoked_at ?? null,
        created_at: d.created_at || new Date().toISOString(),
      };
    });

    keys.sort((a, b) => {
      const tA = new Date(a.created_at).getTime();
      const tB = new Date(b.created_at).getTime();
      return tB - tA;
    });

    return NextResponse.json({ keys });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin', request);

    const limit = checkRateLimit(
      `admin:apiKeyCreate:${ctx.userId}`,
      RATE_LIMITS.adminAction
    );
    if (!limit.success) return rateLimitResponse(limit);

    const body = (await request.json().catch(() => null)) as {
      name?: unknown;
      scopes?: unknown;
      expiresInDays?: unknown;
      allowedIps?: unknown;
    } | null;

    const rawName = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!rawName) {
      return NextResponse.json(
        { error: "'name' is required" },
        { status: 400 }
      );
    }
    if (rawName.length > MAX_NAME_LEN) {
      return NextResponse.json(
        { error: `Name must be ${MAX_NAME_LEN} characters or fewer` },
        { status: 400 }
      );
    }

    const scopes = normalizeScopes(body?.scopes ?? []);
    if (scopes === null) {
      return NextResponse.json(
        { error: "'scopes' must be an array of known scope strings" },
        { status: 400 }
      );
    }

    const allowedIps = Array.isArray(body?.allowedIps)
      ? body.allowedIps
          .filter((ip): ip is string => typeof ip === 'string')
          .map((ip) => ip.trim())
          .filter(Boolean)
      : [];

    let expiresAt: string | null = null;
    const rawExpiry = body?.expiresInDays;
    if (
      typeof rawExpiry === 'number' &&
      Number.isFinite(rawExpiry) &&
      rawExpiry > 0
    ) {
      const days = Math.min(Math.floor(rawExpiry), MAX_EXPIRY_DAYS);
      expiresAt = new Date(
        Date.now() + days * 24 * 60 * 60 * 1000
      ).toISOString();
    }

    const { plaintext, hash, prefix } = generateApiKey();
    const keyId = `key_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const nowIso = new Date().toISOString();

    const db = getAdminDb();

    const fullDoc = cleanForFirestore({
      id: keyId,
      account_id: ctx.accountId,
      accountId: ctx.accountId,
      created_by: ctx.userId,
      name: rawName,
      key_prefix: prefix,
      key_hash: hash,
      scopes,
      allowed_ips: allowedIps,
      last_used_at: null,
      expires_at: expiresAt,
      revoked_at: null,
      created_at: nowIso,
    });

    // Save both primary record & O(1) hash lookup index atomically
    const batch = db.batch();
    batch.set(db.collection('api_keys').doc(keyId), fullDoc);
    batch.set(db.collection('api_key_hashes').doc(hash), {
      key_id: keyId,
      account_id: ctx.accountId,
      created_at: nowIso,
    });
    await batch.commit();

    const safeData = {
      id: keyId,
      name: rawName,
      key_prefix: prefix,
      scopes,
      allowed_ips: allowedIps,
      last_used_at: null,
      expires_at: expiresAt,
      revoked_at: null,
      created_at: nowIso,
    };

    return NextResponse.json(
      {
        key: safeData,
        // Plaintext — shown to the admin exactly once.
        plaintext,
      },
      { status: 201 }
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}
