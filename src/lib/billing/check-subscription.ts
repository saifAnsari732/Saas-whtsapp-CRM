import { getAdminDb } from "@/lib/firebase/admin";

const PAID_PLANS = [
  "starter",
  "coexistence",
  "essential",
  "growth",
  "allinone",
  "all-in-one",
  "enterprise",
];

export interface SubscriptionCheckResult {
  isActive: boolean;
  status: "active" | "trial" | "expired" | "blocked";
  isSuperAdmin: boolean;
}

function parseDateSafe(val: any): Date | null {
  if (!val) return null;
  if (typeof val.toDate === "function") return val.toDate();
  if (typeof val._seconds === "number") return new Date(val._seconds * 1000);
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Server-side subscription & trial verification (fail-closed).
 * Used by (dashboard)/layout.tsx and API routes to block expired/blocked accounts
 * before any dashboard UI or operational API executes.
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
      return { isActive: true, status: "active", isSuperAdmin: true };
    }

    // 2. Fetch account document
    const accountDoc = await db.collection("accounts").doc(accountId).get();
    if (!accountDoc.exists) {
      return { isActive: false, status: "expired", isSuperAdmin: false };
    }

    const account = accountDoc.data() || {};
    const now = new Date();
    const subscriptionStatus =
      account.subscription_status || account.subscriptionStatus || "trial";

    if (subscriptionStatus === "blocked") {
      return { isActive: false, status: "blocked", isSuperAdmin: false };
    }

    const planName = account.subscription_plan || account.subscriptionPlan || "";
    const hasPaidPlan =
      Boolean(planName) && PAID_PLANS.includes(String(planName).toLowerCase());

    if (subscriptionStatus === "active" && hasPaidPlan) {
      const expiresAt = parseDateSafe(
        account.subscription_expires_at || account.subscriptionExpiresAt
      );
      if (!expiresAt || expiresAt > now) {
        return { isActive: true, status: "active", isSuperAdmin: false };
      }
      return { isActive: false, status: "expired", isSuperAdmin: false };
    }

    if (subscriptionStatus === "expired") {
      return { isActive: false, status: "expired", isSuperAdmin: false };
    }

    // 3. Evaluate 5-day trial
    let trialEndsAt = parseDateSafe(account.trial_ends_at || account.trialEndsAt);
    if (!trialEndsAt) {
      const createdAt = parseDateSafe(account.createdAt || account.created_at) || now;
      trialEndsAt = new Date(createdAt.getTime() + 5 * 24 * 60 * 60 * 1000);
    }

    if (trialEndsAt > now) {
      return { isActive: true, status: "trial", isSuperAdmin: false };
    }

    return { isActive: false, status: "expired", isSuperAdmin: false };
  } catch (err) {
    console.error("[verifyAccountSubscription] Verification error:", err);
    // Fail-closed: never allow access if verification fails
    return { isActive: false, status: "expired", isSuperAdmin: false };
  }
}
