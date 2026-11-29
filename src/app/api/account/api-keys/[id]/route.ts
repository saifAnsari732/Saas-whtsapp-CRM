// ============================================================
// DELETE /api/account/api-keys/[id] — revoke an API key in Firestore.
// ============================================================

import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import {
  checkRateLimit,
  rateLimitResponse,
  RATE_LIMITS,
} from '@/lib/rate-limit';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole('admin', request);

    const limit = checkRateLimit(
      `admin:apiKeyRevoke:${ctx.userId}`,
      RATE_LIMITS.adminAction
    );
    if (!limit.success) return rateLimitResponse(limit);

    const { id } = await params;
    const db = getAdminDb();

    const keyRef = db.collection('api_keys').doc(id);
    const keyDoc = await keyRef.get();

    if (!keyDoc.exists) {
      return NextResponse.json(
        { error: 'API key not found or already revoked' },
        { status: 404 }
      );
    }

    const data = keyDoc.data();
    const keyAccountId = data?.account_id || data?.accountId;

    // Enforce strict tenant isolation: never revoke another account's key
    if (keyAccountId !== ctx.accountId) {
      return NextResponse.json(
        { error: 'API key not found or already revoked' },
        { status: 404 }
      );
    }

    if (data?.revoked_at) {
      return NextResponse.json(
        { error: 'API key not found or already revoked' },
        { status: 404 }
      );
    }

    const nowIso = new Date().toISOString();
    const batch = db.batch();
    batch.set(keyRef, { revoked_at: nowIso }, { merge: true });
    if (data?.key_hash) {
      batch.delete(db.collection('api_key_hashes').doc(data.key_hash));
    }
    await batch.commit();

    return NextResponse.json({ success: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}
