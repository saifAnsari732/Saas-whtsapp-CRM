import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/firebase/session';
import { getAdminDb } from '@/lib/firebase/admin';
import { isPlatformAdmin } from '@/lib/auth/admin-guard';

export const dynamic = 'force-dynamic';

/**
 * Server-side authorization gate for `/SAIF-ANSARI-ADMIN`.
 * Ensures unauthenticated users or non-admin tenants are redirected before
 * any admin dashboard HTML or chunk executes on the client.
 */
export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  let profileRole: string | null = null;
  let profileEmail: string | null = null;
  try {
    const db = getAdminDb();
    const doc = await db.collection('users').doc(user.uid).get();
    if (doc.exists) {
      const data = doc.data();
      profileRole = data?.role || null;
      profileEmail = data?.email || null;
    }
  } catch {
    // Fail-closed: if Firestore lookup fails for non-root email, deny
  }

  if (!isPlatformAdmin(user.email || profileEmail, profileRole)) {
    redirect('/dashboard');
  }

  return <>{children}</>;
}
