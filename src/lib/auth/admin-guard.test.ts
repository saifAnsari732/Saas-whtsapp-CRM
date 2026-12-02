import { beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetRateLimitForTests } from '@/lib/rate-limit';

// Mock Firebase user auth helper & Firestore admin DB
const mockGetFirebaseUser = vi.fn();
vi.mock('@/lib/firebase/auth-helper', () => ({
  getFirebaseUser: (...args: unknown[]) => mockGetFirebaseUser(...args),
}));

const mockDocUpdate = vi.fn().mockResolvedValue({});
const mockDocSet = vi.fn().mockResolvedValue({});
const mockDocDelete = vi.fn().mockResolvedValue({});
const mockColAdd = vi.fn().mockResolvedValue({ id: 'new_doc_123' });
const mockUserDocs = new Map<string, Record<string, any>>();

const makeCollection = (name: string): any => ({
  doc: (id: string) => ({
    get: async () => {
      if (name === 'users') {
        const d = mockUserDocs.get(id);
        return { exists: Boolean(d), data: () => d };
      }
      return { exists: true, data: () => ({ name: 'Test Account' }) };
    },
    update: (...args: unknown[]) => mockDocUpdate(...args),
    set: (...args: unknown[]) => mockDocSet(...args),
    delete: (...args: unknown[]) => mockDocDelete(...args),
    collection: (sub: string) => makeCollection(sub),
  }),
  get: async () => ({
    size: mockUserDocs.size,
    empty: false,
    docs: [],
    forEach: () => {},
  }),
  where: () => ({
    limit: () => ({
      get: async () => ({ empty: true, docs: [] }),
    }),
  }),
  orderBy: () => ({
    get: async () => ({ forEach: () => {} }),
    limit: () => ({
      get: async () => ({ docs: [] }),
    }),
  }),
  add: (...args: unknown[]) => mockColAdd(...args),
});

vi.mock('@/lib/firebase/admin', () => ({
  getAdminDb: () => ({
    collection: (name: string) => makeCollection(name),
    collectionGroup: () => ({
      limit: () => ({
        get: async () => ({ docs: [] }),
      }),
    }),
  }),
}));

const { GET: getAdminStats } = await import('@/app/api/admin/stats/route');
const { PATCH: patchAdminUsers } = await import('@/app/api/admin/users/route');
const { POST: postAdminCoupons, DELETE: deleteAdminCoupons } = await import(
  '@/app/api/admin/coupons/route'
);
const { GET: getAdminApiUsage } = await import('@/app/api/admin/api-usage/route');

beforeEach(() => {
  __resetRateLimitForTests();
  mockGetFirebaseUser.mockReset();
  mockDocUpdate.mockClear();
  mockDocSet.mockClear();
  mockDocDelete.mockClear();
  mockColAdd.mockClear();
  mockUserDocs.clear();

  mockUserDocs.set('admin_uid_1', {
    uid: 'admin_uid_1',
    email: 'ansarisaifuddin732@gmail.com',
    role: 'superadmin',
    accountId: 'acc_admin_1',
  });
  mockUserDocs.set('regular_uid_1', {
    uid: 'regular_uid_1',
    email: 'attacker@gmail.com',
    role: 'user',
    accountId: 'acc_user_1',
  });
  mockUserDocs.set('non_admin_with_role_uid', {
    uid: 'non_admin_with_role_uid',
    email: 'kisandeveloper2@gmail.com',
    role: 'admin',
    accountId: 'acc_root_2',
  });
});

describe('Techmine Admin Deep Security Suite', () => {
  it('1. rejects unauthenticated requests with 401 and no-store headers', async () => {
    mockGetFirebaseUser.mockResolvedValue(null);
    const req = new Request('https://www.techmine.online/api/admin/stats', {
      headers: { 'x-forwarded-for': '198.51.100.1' },
    });
    const res = await getAdminStats(req);
    expect(res.status).toBe(401);
    expect(res.headers.get('cache-control')).toContain('no-store');
    expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
  });

  it('2. rejects regular non-admin users with 403 Forbidden (privilege escalation blocked)', async () => {
    mockGetFirebaseUser.mockResolvedValue({
      uid: 'regular_uid_1',
      email: 'attacker@gmail.com',
    });

    const req = new Request('https://www.techmine.online/api/admin/stats', {
      headers: { 'x-forwarded-for': '198.51.100.2' },
    });
    const res = await getAdminStats(req);
    const json = await res.json();
    expect(res.status).toBe(403);
    expect(json.error).toContain('Forbidden');
  });

  it('3. blocks Cross-Origin CSRF mutations with 403', async () => {
    mockGetFirebaseUser.mockResolvedValue({
      uid: 'admin_uid_1',
      email: 'ansarisaifuddin732@gmail.com',
    });

    const req = new Request('https://www.techmine.online/api/admin/users', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Host: 'www.techmine.online',
        Origin: 'https://evil-attacker.com',
        'x-forwarded-for': '198.51.100.3',
      },
      body: JSON.stringify({ user_id: 'regular_uid_1', action: 'block' }),
    });

    const res = await patchAdminUsers(req);
    const json = await res.json();
    expect(res.status).toBe(403);
    expect(json.error).toContain('Cross-site');
    expect(mockDocUpdate).not.toHaveBeenCalled();
  });

  it('4. enforces rate limit on admin mutations (returns 429 on flood)', async () => {
    mockGetFirebaseUser.mockResolvedValue({
      uid: 'admin_uid_1',
      email: 'ansarisaifuddin732@gmail.com',
    });

    for (let i = 0; i < 20; i++) {
      const okReq = new Request('https://www.techmine.online/api/admin/users', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Host: 'www.techmine.online',
          Origin: 'https://www.techmine.online',
          'x-forwarded-for': '203.0.113.55',
        },
        body: JSON.stringify({ user_id: 'regular_uid_1', action: 'unblock' }),
      });
      const r = await patchAdminUsers(okReq);
      expect(r.status).toBe(200);
    }

    const floodReq = new Request('https://www.techmine.online/api/admin/users', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Host: 'www.techmine.online',
        Origin: 'https://www.techmine.online',
        'x-forwarded-for': '203.0.113.55',
      },
      body: JSON.stringify({ user_id: 'regular_uid_1', action: 'unblock' }),
    });
    const floodRes = await patchAdminUsers(floodReq);
    expect(floodRes.status).toBe(429);
  });

  it('5. blocks Firestore path traversal & __proto__ document ID injection', async () => {
    mockGetFirebaseUser.mockResolvedValue({
      uid: 'admin_uid_1',
      email: 'ansarisaifuddin732@gmail.com',
    });

    for (const badId of ['../users/victim', 'a/b', '__proto__']) {
      const userReq = new Request('https://www.techmine.online/api/admin/users', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '198.51.100.5',
        },
        body: JSON.stringify({ user_id: badId, action: 'block' }),
      });
      const userRes = await patchAdminUsers(userReq);
      expect(userRes.status).toBe(400);

      const couponReq = new Request(
        `https://www.techmine.online/api/admin/coupons?id=${encodeURIComponent(badId)}`,
        {
          method: 'DELETE',
          headers: { 'x-forwarded-for': '198.51.100.5' },
        }
      );
      const couponRes = await deleteAdminCoupons(couponReq);
      expect(couponRes.status).toBe(400);
    }
    expect(mockDocUpdate).not.toHaveBeenCalled();
    expect(mockDocDelete).not.toHaveBeenCalled();
  });

  it('6. rejects unknown actions, negative credits, and invalid coupon discount bounds', async () => {
    mockGetFirebaseUser.mockResolvedValue({
      uid: 'admin_uid_1',
      email: 'ansarisaifuddin732@gmail.com',
    });

    const badActionReq = new Request('https://www.techmine.online/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.6' },
      body: JSON.stringify({ user_id: 'regular_uid_1', action: 'drop_database' }),
    });
    expect((await patchAdminUsers(badActionReq)).status).toBe(400);

    const negCreditReq = new Request('https://www.techmine.online/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.6' },
      body: JSON.stringify({
        user_id: 'regular_uid_1',
        action: 'grant_wallet_credit',
        plan_id: -500,
      }),
    });
    expect((await patchAdminUsers(negCreditReq)).status).toBe(400);

    const badDiscountReq = new Request('https://www.techmine.online/api/admin/coupons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.6' },
      body: JSON.stringify({
        code: 'FREE150',
        discount_type: 'percentage',
        discount_value: 150,
      }),
    });
    expect((await postAdminCoupons(badDiscountReq)).status).toBe(400);
  });

  it('7. denies non-root accounts even with DB role=admin and prevents self-block / self-demote for root superadmin', async () => {
    mockGetFirebaseUser.mockResolvedValue({
      uid: 'non_admin_with_role_uid',
      email: 'kisandeveloper2@gmail.com',
    });

    const deniedReq = new Request('https://www.techmine.online/api/admin/stats', {
      headers: { 'x-forwarded-for': '198.51.100.7' },
    });
    expect((await getAdminStats(deniedReq)).status).toBe(403);

    mockGetFirebaseUser.mockResolvedValue({
      uid: 'admin_uid_1',
      email: 'ansarisaifuddin732@gmail.com',
    });

    const selfBlockReq = new Request('https://www.techmine.online/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.7' },
      body: JSON.stringify({ user_id: 'admin_uid_1', action: 'block' }),
    });
    expect((await patchAdminUsers(selfBlockReq)).status).toBe(403);

    const selfDemoteReq = new Request('https://www.techmine.online/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.7' },
      body: JSON.stringify({ user_id: 'admin_uid_1', action: 'toggle_role' }),
    });
    expect((await patchAdminUsers(selfDemoteReq)).status).toBe(403);
    expect(mockDocUpdate).not.toHaveBeenCalled();
  });

  it('8. allows verified platform admin and writes audit log on mutation', async () => {
    mockGetFirebaseUser.mockResolvedValue({
      uid: 'admin_uid_1',
      email: 'ansarisaifuddin732@gmail.com',
    });

    const statsReq = new Request('https://www.techmine.online/api/admin/stats', {
      headers: { 'x-forwarded-for': '198.51.100.8' },
    });
    const statsRes = await getAdminStats(statsReq);
    expect(statsRes.status).toBe(200);
    expect(statsRes.headers.get('cache-control')).toContain('no-store');

    const blockUserReq = new Request('https://www.techmine.online/api/admin/users', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Host: 'www.techmine.online',
        Origin: 'https://www.techmine.online',
        'x-forwarded-for': '198.51.100.8',
      },
      body: JSON.stringify({ user_id: 'regular_uid_1', action: 'block' }),
    });
    const blockRes = await patchAdminUsers(blockUserReq);
    expect(blockRes.status).toBe(200);
    expect(mockDocUpdate).toHaveBeenCalled();
    expect(mockColAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        admin_uid: 'admin_uid_1',
        action: 'users.block',
        target_id: 'regular_uid_1',
        ip: '198.51.100.8',
      })
    );
  });

  it('9. protects /api/admin/api-usage with 401/403 and returns usage breakdown for superadmin', async () => {
    mockGetFirebaseUser.mockResolvedValueOnce(null);
    const unauthRes = await getAdminApiUsage(
      new Request('https://www.techmine.online/api/admin/api-usage', {
        headers: { 'x-forwarded-for': '198.51.100.9' },
      })
    );
    expect(unauthRes.status).toBe(401);

    mockGetFirebaseUser.mockResolvedValueOnce({
      uid: 'regular_uid_1',
      email: 'attacker@gmail.com',
    });
    const nonAdminRes = await getAdminApiUsage(
      new Request('https://www.techmine.online/api/admin/api-usage', {
        headers: { 'x-forwarded-for': '198.51.100.9' },
      })
    );
    expect(nonAdminRes.status).toBe(403);

    mockGetFirebaseUser.mockResolvedValueOnce({
      uid: 'admin_uid_1',
      email: 'ansarisaifuddin732@gmail.com',
    });
    const okRes = await getAdminApiUsage(
      new Request('https://www.techmine.online/api/admin/api-usage', {
        headers: { 'x-forwarded-for': '198.51.100.9' },
      })
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('cache-control')).toContain('no-store');
    const json = await okRes.json();
    expect(json).toHaveProperty('summary');
    expect(json).toHaveProperty('clients');
    expect(json).toHaveProperty('recentLogs');
    expect(json).toHaveProperty('auditLogs');
  });
});
