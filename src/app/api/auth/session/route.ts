import { NextRequest, NextResponse } from 'next/server';
import { createSessionCookie } from '@/lib/firebase/session';
import { getAdminAuth, getAdminDb, cleanForFirestore } from '@/lib/firebase/admin';

export const MAX_ACTIVE_DEVICES = 2;

interface ActiveDeviceSession {
  deviceId: string;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
}

async function resolveUidFromRequest(req: NextRequest): Promise<string | null> {
  const adminAuth = getAdminAuth();
  const authHeader = req.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      try {
        const decoded = await adminAuth.verifyIdToken(token);
        return decoded.uid;
      } catch {}
    }
  }

  const sessionCookie = req.cookies.get('__session')?.value;
  if (sessionCookie) {
    try {
      const decoded = await adminAuth.verifySessionCookie(sessionCookie, false);
      return decoded.uid;
    } catch {
      try {
        const decoded = await adminAuth.verifyIdToken(sessionCookie);
        return decoded.uid;
      } catch {}
    }
  }

  return null;
}

// GET /api/auth/session — validate whether current browser/device is still within the active 2-device cap
export async function GET(req: NextRequest) {
  try {
    const uid = await resolveUidFromRequest(req);
    if (!uid) {
      return NextResponse.json({ valid: false, reason: 'unauthenticated' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const deviceId =
      searchParams.get('deviceId')?.trim() ||
      req.cookies.get('__device_id')?.value?.trim() ||
      '';

    const db = getAdminDb();
    const userSnap = await db.collection('users').doc(uid).get();
    const userData = userSnap.data();
    const activeSessions: ActiveDeviceSession[] = Array.isArray(userData?.activeSessions)
      ? userData.activeSessions
      : [];

    // Legacy accounts with no recorded sessions yet stay valid until their next login.
    if (activeSessions.length === 0) {
      return NextResponse.json({
        valid: true,
        activeDevices: 0,
        maxDevices: MAX_ACTIVE_DEVICES,
      });
    }

    const isAllowed = Boolean(deviceId && activeSessions.some((s) => s.deviceId === deviceId));
    if (!isAllowed) {
      const response = NextResponse.json(
        {
          valid: false,
          reason: 'device_limit_exceeded',
          activeDevices: activeSessions.length,
          maxDevices: MAX_ACTIVE_DEVICES,
        },
        { status: 401 },
      );
      response.cookies.set('__session', '', { maxAge: 0, path: '/' });
      return response;
    }

    return NextResponse.json({
      valid: true,
      deviceId,
      activeDevices: activeSessions.length,
      maxDevices: MAX_ACTIVE_DEVICES,
    });
  } catch (error) {
    console.warn('[Auth Session GET] Warning:', error);
    return NextResponse.json({ valid: true, maxDevices: MAX_ACTIVE_DEVICES });
  }
}

// POST /api/auth/session — create session cookie, provision account if needed, and enforce max 2 active devices
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { idToken, fullName, deviceId: rawDeviceId } = body || {};
    if (!idToken) return NextResponse.json({ error: 'No token provided' }, { status: 400 });

    const deviceId =
      (typeof rawDeviceId === 'string' && rawDeviceId.trim()) ||
      req.cookies.get('__device_id')?.value?.trim() ||
      crypto.randomUUID();
    const userAgent = (req.headers.get('user-agent') || 'Unknown Browser').slice(0, 180);

    let decoded: any;
    try {
      decoded = await getAdminAuth().verifyIdToken(idToken);
    } catch (vErr) {
      console.warn('[Auth Session] verifyIdToken warning:', vErr);
    }

    const uid = decoded?.uid;
    const email = decoded?.email || '';
    let activeCount = 1;

    // If verified UID exists, ensure user/account docs exist and register this device (max 2 devices)
    if (uid) {
      try {
        const db = getAdminDb();
        const userRef = db.collection('users').doc(uid);
        const userSnap = await userRef.get();
        const nowIso = new Date().toISOString();

        const existingSessions: ActiveDeviceSession[] =
          userSnap.exists && Array.isArray(userSnap.data()?.activeSessions)
            ? userSnap.data()!.activeSessions
            : [];

        const existingEntry = existingSessions.find((s) => s.deviceId === deviceId);
        const updatedSession: ActiveDeviceSession = {
          deviceId,
          userAgent,
          createdAt: existingEntry?.createdAt || nowIso,
          lastSeenAt: nowIso,
        };

        // Keep newest MAX_ACTIVE_DEVICES sessions; evict oldest session(s) when > 2 devices log in.
        const nextSessions = [
          updatedSession,
          ...existingSessions.filter((s) => s.deviceId !== deviceId),
        ]
          .sort((a, b) => new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime())
          .slice(0, MAX_ACTIVE_DEVICES);

        activeCount = nextSessions.length;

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
            createdAt: nowIso,
            updatedAt: nowIso,
          });

          // Create user doc with activeSessions
          await userRef.set(
            cleanForFirestore({
              uid,
              fullName: fullName || email || 'User',
              email,
              accountId: accountRef.id,
              accountRole: 'owner',
              avatarUrl: null,
              role: 'user',
              betaFeatures: [],
              activeSessions: nextSessions,
              createdAt: nowIso,
              updatedAt: nowIso,
            }),
          );

          // Create initial wallet doc
          await accountRef.collection('wallet').doc('data').set({
            balance: 0,
            lowBalanceAlert: 100,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        } else {
          await userRef.set(
            cleanForFirestore({
              activeSessions: nextSessions,
              updatedAt: nowIso,
            }),
            { merge: true },
          );
        }
      } catch (dbErr) {
        console.warn('[Auth Session] Profile/device tracking fallback warning:', dbErr);
      }
    }

    let sessionCookie: string | null = null;
    try {
      sessionCookie = await createSessionCookie(idToken);
    } catch (cErr) {
      console.warn('[Auth Session] createSessionCookie fallback:', cErr);
    }

    const response = NextResponse.json({
      success: true,
      uid: uid || 'authenticated',
      deviceId,
      activeDevices: activeCount,
      maxDevices: MAX_ACTIVE_DEVICES,
    });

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
      response.cookies.set('__session', idToken, {
        maxAge: 60 * 60 * 24 * 14,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
      });
    }

    // Store device identifier cookie for active-device verification
    response.cookies.set('__device_id', deviceId, {
      maxAge: 60 * 60 * 24 * 14,
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });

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

// DELETE /api/auth/session — sign out & release current device slot
export async function DELETE(req: NextRequest) {
  try {
    const uid = await resolveUidFromRequest(req);
    const deviceId =
      req.nextUrl.searchParams.get('deviceId')?.trim() ||
      req.cookies.get('__device_id')?.value?.trim() ||
      '';

    if (uid && deviceId) {
      const db = getAdminDb();
      const userRef = db.collection('users').doc(uid);
      const userSnap = await userRef.get();
      if (userSnap.exists && Array.isArray(userSnap.data()?.activeSessions)) {
        const filtered = userSnap
          .data()!
          .activeSessions.filter((s: ActiveDeviceSession) => s.deviceId !== deviceId);
        await userRef.set(
          cleanForFirestore({
            activeSessions: filtered,
            updatedAt: new Date().toISOString(),
          }),
          { merge: true },
        );
      }
    }
  } catch (err) {
    console.warn('[Auth Session DELETE] Device cleanup warning:', err);
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set('__session', '', { maxAge: 0, path: '/' });
  response.cookies.set('__device_id', '', { maxAge: 0, path: '/' });
  try {
    const { clearAuthTokenCookies } = await import('@/lib/auth/jwt');
    clearAuthTokenCookies(response);
  } catch {}
  return response;
}
