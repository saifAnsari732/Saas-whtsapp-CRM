import { getAccountContext } from '@/lib/firebase/auth-helper';

export interface CoexistenceAuthUser {
  userId: string;
  accountId: string;
}

/**
 * Strict authentication resolver for WhatsApp Coexistence & Baileys endpoints.
 * Requires a valid Firebase/session context and never accepts unauthenticated query hints.
 */
export async function getCoexistenceUser(req: Request): Promise<CoexistenceAuthUser> {
  const accCtx = await getAccountContext(req as any).catch(() => null);
  if (accCtx?.user?.uid) {
    return {
      userId: accCtx.user.uid,
      accountId: accCtx.accountId || accCtx.user.uid,
    };
  }

  const err = new Error('Unauthorized');
  (err as any).status = 401;
  throw err;
}
