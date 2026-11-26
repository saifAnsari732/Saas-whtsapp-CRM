// ============================================================
// API key store — Firebase Firestore persistence for public API keys.
//
// Keys are stored hashed (SHA-256) in the top-level `api_keys`
// collection (doc ID = keyId) AND indexed by `key_hash` for O(1)
// authentication lookup without scanning accounts.
// ============================================================

import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin';

/** Shape of an `api_keys` document as the auth path consumes it. */
export interface ApiKeyRow {
  id: string;
  account_id: string;
  created_by: string | null;
  name: string;
  key_prefix?: string;
  scopes: string[];
  allowed_ips?: string[];
  expires_at: string | null;
  revoked_at: string | null;
  last_used_at?: string | null;
  created_at?: string;
}

/**
 * Look up an *active* key by its SHA-256 hash in Firestore.
 * Returns null if no document matches, or if the matching key is
 * revoked or expired.
 */
export async function findActiveKeyByHash(
  hash: string
): Promise<ApiKeyRow | null> {
  try {
    const db = getAdminDb();
    if (!db) return null;

    // 1. Direct hash-index lookup (O(1) document read, no composite index needed)
    let data: Record<string, any> | null = null;
    let docId: string | null = null;

    const hashIndexDoc = await db.collection('api_key_hashes').doc(hash).get();
    if (hashIndexDoc.exists) {
      const idx = hashIndexDoc.data();
      if (idx?.key_id) {
        const keyDoc = await db.collection('api_keys').doc(idx.key_id).get();
        if (keyDoc.exists) {
          docId = keyDoc.id;
          data = keyDoc.data() || null;
        }
      }
    }

    // 2. Fallback query on `api_keys` where key_hash == hash
    if (!data) {
      const snap = await db
        .collection('api_keys')
        .where('key_hash', '==', hash)
        .limit(1)
        .get();
      if (!snap.empty) {
        docId = snap.docs[0].id;
        data = snap.docs[0].data();
      }
    }

    if (!data || !docId) return null;

    if (data.revoked_at) return null;
    if (data.expires_at && new Date(data.expires_at).getTime() <= Date.now()) {
      return null;
    }

    return {
      id: docId,
      account_id: data.account_id || data.accountId,
      created_by: data.created_by ?? null,
      name: data.name || 'API Key',
      key_prefix: data.key_prefix,
      scopes: Array.isArray(data.scopes) ? data.scopes : [],
      allowed_ips: Array.isArray(data.allowed_ips) ? data.allowed_ips : [],
      expires_at: data.expires_at ?? null,
      revoked_at: data.revoked_at ?? null,
      last_used_at: data.last_used_at ?? null,
      created_at: data.created_at,
    };
  } catch (err) {
    console.error('[api-keys/store] Firestore lookup error:', err);
    return null;
  }
}

/**
 * Fetch the account name for a resolved key from Firestore.
 */
export async function getAccountName(
  accountId: string
): Promise<string | null> {
  try {
    const db = getAdminDb();
    if (!db) return null;
    const doc = await db.collection('accounts').doc(accountId).get();
    if (!doc.exists) return null;
    const data = doc.data();
    return (data?.name as string) ?? 'My Workspace';
  } catch {
    return null;
  }
}

/**
 * Best-effort `last_used_at` + usage counter bump in Firestore.
 * Fire-and-forget from the auth path so it never slows the caller.
 */
export function touchLastUsed(id: string): void {
  try {
    const db = getAdminDb();
    if (!db) return;
    const nowIso = new Date().toISOString();
    void db
      .collection('api_keys')
      .doc(id)
      .set(cleanForFirestore({ last_used_at: nowIso }), { merge: true })
      .catch((err) => {
        console.warn('[api-keys/store] last_used_at bump failed:', err?.message || err);
      });
  } catch {}
}

/**
 * Log an external API request into `accounts/{accountId}/api_logs`
 * so the tenant can inspect live API traffic & debug status codes
 * right from their Developer Hub dashboard.
 */
export function logApiRequest(entry: {
  accountId: string;
  keyId: string;
  keyName?: string;
  method: string;
  endpoint: string;
  status: number;
  to?: string | null;
  messageType?: string | null;
  channel?: string | null;
  durationMs?: number;
  error?: string | null;
}): void {
  try {
    const db = getAdminDb();
    if (!db) return;
    const logId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const record = cleanForFirestore({
      id: logId,
      account_id: entry.accountId,
      key_id: entry.keyId,
      key_name: entry.keyName || null,
      method: entry.method,
      endpoint: entry.endpoint,
      status: entry.status,
      to: entry.to || null,
      message_type: entry.messageType || null,
      channel: entry.channel || null,
      duration_ms: entry.durationMs ?? null,
      error: entry.error || null,
      created_at: new Date().toISOString(),
    });
    void db
      .collection('accounts')
      .doc(entry.accountId)
      .collection('api_logs')
      .doc(logId)
      .set(record)
      .catch(() => {});
  } catch {}
}
