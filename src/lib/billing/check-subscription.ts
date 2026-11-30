import { getAdminDb } from "@/lib/firebase/admin";
import { evaluateSubscriptionLifecycle } from "@/lib/billing/pricing-engine";

export interface SubscriptionCheckResult {
  isActive: boolean;
  status: "active" | "trial" | "expired" | "blocked";
  isSuperAdmin: boolean;
  daysRemaining?: number;
  expiresAt?: string | null;
}

/**
 * Server-side subscription & trial verification (fail-closed).
 * Uses canonical date-enforced lifecycle engine so plans activate and expire
 * strictly by timestamp and auto-sync expired status to Firestore.
 */
export async function verifyAccountSubscription(
  accountId: string,
  userId: string
): Promise<SubscriptionCheckResult> {
  try {
    const db = getAdminDb();

    // 1. Check Super Admin status from Firestore user doc / ADMIN_EMAILS
    const ADMIN_EMAILS = [
      "ansarisaifuddin732@gmail.com",
      "kisandeveloper2@gmail.com",
      ...(process.env.ADMIN_EMAILS
        ? process.env.ADMIN_EMAILS.split(",").map((e) => e.trim().toLowerCase())
        : []),
      ...(process.env.NEXT_PUBLIC_ADMIN_EMAILS
        ? process.env.NEXT_PUBLIC_ADMIN_EMAILS.split(",").map((e) => e.trim().toLowerCase())
        : []),
    ];

    const userDoc = await db.collection("users").doc(userId).get();
    const userData = userDoc.data();
    const isSuperAdmin = Boolean(
      userData?.role === "admin" ||
        userData?.role === "superadmin" ||
        (userData?.email && ADMIN_EMAILS.includes(String(userData.email).toLowerCase()))
    );

    if (isSuperAdmin) {
      return { isActive: true, status: "active", isSuperAdmin: true, daysRemaining: 365, expiresAt: null };
    }

    // 2. Fetch account document
    const accountDoc = await db.collection("accounts").doc(accountId).get();
    if (!accountDoc.exists) {
      return { isActive: false, status: "expired", isSuperAdmin: false, daysRemaining: 0, expiresAt: null };
    }

    const account = accountDoc.data() || {};
    const lifecycle = evaluateSubscriptionLifecycle(account);

    // Auto-sync expired status back to Firestore asynchronously if date has passed
    if (lifecycle.needsDbExpirySync) {
      db.collection("accounts")
        .doc(accountId)
        .update({
          subscriptionStatus: "expired",
          subscription_status: "expired",
        })
        .catch(() => {});
    }

    return {
      isActive: lifecycle.isActive,
      status: lifecycle.status,
      isSuperAdmin: false,
      daysRemaining: lifecycle.daysRemaining,
      expiresAt: lifecycle.expiresAt,
    };
  } catch (err) {
    console.error("[verifyAccountSubscription] Verification error:", err);
    // Fail-closed: never allow access if verification fails
    return { isActive: false, status: "expired", isSuperAdmin: false, daysRemaining: 0, expiresAt: null };
  }
}
