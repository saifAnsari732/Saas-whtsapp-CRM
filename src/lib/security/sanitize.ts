/**
 * Central Cybersecurity & Input Sanitization Library
 * Protects against:
 *  - SQL Injection & PostgREST Filter Injection
 *  - Stored / Reflected / DOM XSS
 *  - Directory / Path Traversal
 *  - Firestore Document ID Injection
 */

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
  '/': '&#x2F;',
};

/**
 * Strictly escape HTML entities before interpolating untrusted strings into HTML/document.write.
 */
export function escapeHtml(input: unknown): string {
  if (input === null || input === undefined) return '';
  return String(input).replace(/[&<>"'`/]/g, (ch) => HTML_ESCAPE_MAP[ch] || ch);
}

/**
 * Sanitize a value before embedding in a PostgREST `.or(...)` filter expression.
 * Strips all PostgREST grammar metacharacters (`,`, `(`, `)`, `*`, `\`, `"`, `'`, `;`, null bytes).
 */
export function sanitizePostgrestValue(input: unknown): string {
  if (input === null || input === undefined) return '';
  return String(input)
    .replace(/[\0,()*"'\\;]/g, '')
    .trim()
    .slice(0, 128);
}

/**
 * Escape SQL LIKE / ILIKE wildcards (`\`, `%`, `_`) so user search input
 * cannot inject arbitrary wildcard patterns or cause ReDoS/table scans.
 */
export function escapeSqlLikePattern(input: unknown): string {
  if (input === null || input === undefined) return '';
  return String(input)
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_')
    .slice(0, 200);
}

/**
 * Strictly sanitize a filesystem path segment (e.g. userId for session folders).
 * Guarantees ONLY `[a-zA-Z0-9_-]` characters — prevents `..`, `/`, `\`, null bytes.
 */
export function sanitizePathSegment(input: unknown, fallback = 'default'): string {
  if (typeof input !== 'string') return fallback;
  const cleaned = input.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!cleaned || cleaned === '.' || cleaned === '..') return fallback;
  return cleaned;
}

/**
 * Validate a Firestore document ID (blocks `/`, `..`, and reserved `__...__` IDs).
 */
export function isValidFirestoreDocId(input: unknown): boolean {
  if (typeof input !== 'string') return false;
  if (!input || input.length > 128) return false;
  if (input.includes('/') || input.includes('\\') || input.includes('..')) return false;
  if (/^__.*__$/.test(input)) return false;
  return true;
}

/**
 * Edge WAF heuristic detector for SQL Injection, XSS, and Path Traversal
 * in URL paths and query strings. Designed for zero false positives on normal CRM traffic.
 */
const ATTACK_PATTERNS: readonly { name: string; regex: RegExp }[] = [
  // Classic SQL Injection
  { name: 'sqli_union', regex: /\bunion\s+(all\s+)?select\b/i },
  { name: 'sqli_tautology', regex: /(['"`])\s*(or|and)\s*\1?\s*\d+\s*=\s*\d+/i },
  { name: 'sqli_stacked_drop', regex: /;\s*(drop|truncate|alter|delete\s+from|insert\s+into|exec|execute)\b/i },
  { name: 'sqli_time_blind', regex: /\b(waitfor\s+delay|pg_sleep|benchmark\s*\(|sleep\s*\(\s*\d+\s*\))/i },
  { name: 'sqli_info_schema', regex: /\binformation_schema\.(tables|columns)\b/i },
  // XSS in URL / Query
  { name: 'xss_script_tag', regex: /<\s*script\b[^>]*>/i },
  { name: 'xss_event_handler', regex: /\bon(error|load|mouseover|focus|click)\s*=\s*['"]?[^&\s]+/i },
  { name: 'xss_js_uri', regex: /javascript\s*:/i },
  // Path Traversal
  { name: 'path_traversal', regex: /(\.\.[\\/]|%2e%2e(%2f|%5c|\/|\\))/i },
  // Null byte injection
  { name: 'null_byte', regex: /(%00|\0)/ },
];

export function detectAttackPayload(input: string): { blocked: boolean; rule?: string } {
  if (!input) return { blocked: false };
  let decoded = input;
  try {
    decoded = decodeURIComponent(input);
  } catch {
    // Malformed percent-encoding can itself be an evasion attempt; inspect raw string
  }

  for (const target of [input, decoded]) {
    for (const rule of ATTACK_PATTERNS) {
      if (rule.regex.test(target)) {
        return { blocked: true, rule: rule.name };
      }
    }
  }
  return { blocked: false };
}
