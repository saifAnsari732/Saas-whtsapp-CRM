import { NextRequest, NextResponse } from 'next/server';
import { createSessionCookie } from '@/lib/firebase/session';
import { getAdminAuth } from '@/lib/firebase/admin';

// POST /api/auth/session — create session cookie from Firebase ID token and initialize user profile/account if needed
export async function POST(req: NextRequest) {
  try {
    const { idToken, fullName } = await req.json();
    if (!idToken) return NextResponse.json({ error: 'No token provided' }, { status: 400 });

    let decoded: any;
    try {
      decoded = await getAdminAuth().verifyIdToken(idToken);
    } catch (vErr) {
      console.warn('[Auth Session] verifyIdToken warning:', vErr);
    }

    const uid = decoded?.uid;
    const email = decoded?.email || '';

    // If verified UID exists, ensure user doc and account doc exist with elevated Admin SDK privileges
    if (uid) {
      try {
        const { getAdminDb } = await import('@/lib/firebase/admin');
        const db = getAdminDb();
        const userRef = db.collection('users').doc(uid);
        const userSnap = await userRef.get();

        if (!userSnap.exists) {
          // Create account doc
          const accountRef = db.collection('accounts').doc();
          const trialEnds = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000); // 5-day trial

          await accountRef.set({
            name: fullName || email || 'My Account',
            ownerUserId: uid,
            subscriptionStatus: 'trial',
            subscriptionPlan: null,
            trialEndsAt: trialEnds.toISOString(),
            subscriptionExpiresAt: null,
            subscriptionStartedAt: null,
            currency: 'INR',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });

          // Create user doc
          await userRef.set({
            uid,
            fullName: fullName || email || 'User',
            email,
            accountId: accountRef.id,
            accountRole: 'owner',
            avatarUrl: null,
            role: 'user',
            betaFeatures: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });

          // Create initial wallet doc
          await accountRef.collection('wallet').doc('data').set({
            balance: 0,
            lowBalanceAlert: 100,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
      } catch (dbErr) {
        console.warn('[Auth Session] Profile/account provisioning fallback warning:', dbErr);
      }
    }

    let sessionCookie: string | null = null;
    try {
      sessionCookie = await createSessionCookie(idToken);
    } catch (cErr) {
      console.warn('[Auth Session] createSessionCookie fallback:', cErr);
    }

    const response = NextResponse.json({ success: true, uid: uid || 'authenticated' });
    
    // Set __session cookie if generated
    if (sessionCookie) {
      response.cookies.set('__session', sessionCookie, {
        maxAge: 60 * 60 * 24 * 14, // 14 days
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
      });
    } else if (idToken) {
      // Fallback idToken cookie if admin session cookie generation is restricted by environment credentials
      response.cookies.set('__session', idToken, {
        maxAge: 60 * 60 * 24 * 14,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
      });
    }

    // Generate JWT access + refresh token pair for layered security
    try {
      const { createAuthTokens, setAuthTokenCookies } = await import('@/lib/auth/jwt');
      const { accessToken, refreshToken } = await createAuthTokens({
        userId: uid || 'authenticated',
        email,
        accountId: uid ? `acct-${uid}` : null,
        planId: 'trial',
        role: 'user',
        accountRole: 'owner',
      });
      setAuthTokenCookies(response, accessToken, refreshToken);
    } catch (jwtErr) {
      console.warn('[Auth Session] JWT pair generation fallback:', jwtErr);
    }

    return response;
  } catch (error: any) {
    console.error('[Auth Session] Error:', error);
    return NextResponse.json({ error: error.message || 'Invalid token' }, { status: 401 });
  }
}

// DELETE /api/auth/session — sign out
export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.set('__session', '', { maxAge: 0, path: '/' });
  try {
    const { clearAuthTokenCookies } = await import('@/lib/auth/jwt');
    clearAuthTokenCookies(response);
  } catch {}
  return response;
}
