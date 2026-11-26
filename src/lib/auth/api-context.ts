// ============================================================
// Public API authentication — resolve a request's API key into an
// account context backed by Firebase Firestore.
//
// Supports:
//   1. `Authorization: Bearer wacrm_live_...`
//   2. `X-API-Key: wacrm_live_...` (convenient for external webhooks/cURL)
//   3. Optional per-key IP allowlist (`allowed_ips`)
//   4. Per-key rate limiting + scope enforcement
// ============================================================

import type { SupabaseClient } from '@/lib/supabase';

import { supabaseAdmin } from '@/lib/flows/admin-client';
import { findActiveKeyByHash, touchLastUsed } from '@/lib/api-keys/store';
import { hashApiKey, looksLikeApiKey } from '@/lib/api-keys/keys';
import { hasScope, type ApiScope } from '@/lib/api-keys/scopes';
import { forbidden, rateLimited, unauthorized } from '@/lib/api/v1/respond';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';

export interface ApiKeyContext {
  authType: 'api_key';
  supabase: SupabaseClient;
  accountId: string;
  keyId: string;
  keyName: string;
  scopes: string[];
  createdBy: string | null;
}

/**
 * Extract the API key from `Authorization: Bearer ...` or `X-API-Key` header.
 */
function extractKey(request: Request): string | null {
  const xApiKey = request.headers.get('x-api-key');
  if (xApiKey && xApiKey.trim().length > 0) {
    return xApiKey.trim();
  }

  const header = request.headers.get('authorization');
  if (!header) return null;
  const value = header.startsWith('Bearer ')
    ? header.slice('Bearer '.length).trim()
    : header.trim();
  return value.length > 0 ? value : null;
}

function extractCallerIp(request: Request): string | null {
  const xff = request.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return null;
}

/**
 * Authenticate a public-API request and (optionally) enforce a scope.
 */
export async function requireApiKey(
  request: Request,
  scope?: ApiScope
): Promise<ApiKeyContext> {
  const presented = extractKey(request);
  if (!presented || !looksLikeApiKey(presented)) {
    throw unauthorized();
  }

  const row = await findActiveKeyByHash(hashApiKey(presented));
  if (!row) {
    throw unauthorized();
  }

  // Rate-limit per key, before the scope/IP check
  const limit = checkRateLimit(`apikey:${row.id}`, RATE_LIMITS.publicApi);
  if (!limit.success) {
    throw rateLimited(limit);
  }

  // Optional IP allowlist enforcement when configured on the key
  if (Array.isArray(row.allowed_ips) && row.allowed_ips.length > 0) {
    const callerIp = extractCallerIp(request);
    if (!callerIp || !row.allowed_ips.includes(callerIp)) {
      throw forbidden(
        `Request IP ${callerIp || 'unknown'} is not in this API key's allowlist`
      );
    }
  }

  if (scope && !hasScope(row.scopes, scope)) {
    throw forbidden(`This API key is missing the '${scope}' scope`);
  }

  touchLastUsed(row.id);

  return {
    authType: 'api_key',
    supabase: supabaseAdmin(),
    accountId: row.account_id,
    keyId: row.id,
    keyName: row.name || 'API Key',
    scopes: row.scopes,
    createdBy: row.created_by,
  };
}
