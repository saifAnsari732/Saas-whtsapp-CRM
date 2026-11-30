import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import {
  detectAttackPayload,
  escapeHtml,
  escapeSqlLikePattern,
  isValidFirestoreDocId,
  sanitizePathSegment,
  sanitizePostgrestValue,
} from './sanitize';
import { proxy as middleware } from '@/proxy';

describe('Cybersecurity & Injection Defense Suite', () => {
  describe('XSS HTML Escaping', () => {
    it('neutralizes script tags and event handler payloads', () => {
      const payload = `<img src=x onerror="alert('xss')">`;
      const escaped = escapeHtml(payload);
      expect(escaped).not.toContain('<');
      expect(escaped).not.toContain('>');
      expect(escaped).not.toContain('"');
      expect(escaped).toBe('&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;');
    });
  });

  describe('SQL / PostgREST Filter Injection Defense', () => {
    it('strips PostgREST metacharacters from .or() filter values', () => {
      const malicious = `hello,account_id.neq.0,id.in.(1,2);--"'`;
      const safe = sanitizePostgrestValue(malicious);
      expect(safe).not.toContain(',');
      expect(safe).not.toContain('(');
      expect(safe).not.toContain(')');
      expect(safe).not.toContain(';');
      expect(safe).not.toContain('"');
      expect(safe).not.toContain("'");
    });

    it('escapes SQL LIKE/ILIKE wildcards', () => {
      expect(escapeSqlLikePattern('100%_admin\\test')).toBe('100\\%\\_admin\\\\test');
    });
  });

  describe('Path Traversal & Firestore Doc ID Defense', () => {
    it('strips directory traversal sequences from path segments', () => {
      expect(sanitizePathSegment('../../etc/passwd')).toBe('etcpasswd');
      expect(sanitizePathSegment('..\\..\\Windows\\System32')).toBe('WindowsSystem32');
      expect(sanitizePathSegment('...')).toBe('default');
      expect(sanitizePathSegment('user_123-abc')).toBe('user_123-abc');
    });

    it('rejects invalid or traversal Firestore document IDs', () => {
      expect(isValidFirestoreDocId('users/admin')).toBe(false);
      expect(isValidFirestoreDocId('../secret')).toBe(false);
      expect(isValidFirestoreDocId('__reserved__')).toBe(false);
      expect(isValidFirestoreDocId('acct_12345')).toBe(true);
    });
  });

  describe('Edge WAF Middleware Protection', () => {
    it('blocks SQL injection payloads in query parameters with 400', async () => {
      const req = new NextRequest(
        "https://app.test/api/contacts?search=1' OR '1'='1 UNION SELECT * FROM users"
      );
      const res = await middleware(req);
      expect(res.status).toBe(400);
    });

    it('blocks XSS script payloads in URLs with 400', async () => {
      const req = new NextRequest(
        'https://app.test/dashboard?q=<script>alert(1)</script>'
      );
      const res = await middleware(req);
      expect(res.status).toBe(400);
    });

    it('blocks path traversal payloads in URLs with 400', async () => {
      const req = new NextRequest(
        'https://app.test/api/whatsapp/coexistence/status?userId=../../etc/passwd'
      );
      const res = await middleware(req);
      expect(res.status).toBe(400);
    });

    it('prevents auth bypass on API routes containing dots in pathname', async () => {
      const req = new NextRequest('https://app.test/api/whatsapp/media/12345.jpg');
      const res = await middleware(req);
      expect(res.status).toBe(401);
    });

    it('requires authentication on /api/whatsapp/coexistence endpoints', async () => {
      const req = new NextRequest('https://app.test/api/whatsapp/coexistence/status');
      const res = await middleware(req);
      expect(res.status).toBe(401);
    });

    it('allows normal benign CRM search queries without false positives', () => {
      expect(detectAttackPayload('/api/contacts?search=Rahul%20Sharma&tag=vip').blocked).toBe(false);
      expect(detectAttackPayload('/dashboard/chats?jid=919876543210@s.whatsapp.net').blocked).toBe(false);
    });
  });
});
