import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { DashboardShell } from "./dashboard-shell";
import { getCurrentAccount } from "@/lib/auth/account";
import { verifyAccountSubscription } from "@/lib/billing/check-subscription";

export const dynamic = "force-dynamic";

// Server layout whose only job is to declare "do not index" metadata
// for the authed app. robots.ts already disallows these paths at the
// crawler-level and middleware redirects unauthenticated visitors, so
// this is belt-and-suspenders — but SEO-critical if a URL ever leaks
// via a link shared externally.
export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

const ALWAYS_ACCESSIBLE_PATHS = ["/billing", "/profile", "/SAIF-ANSARI-ADMIN"];

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headerStore = await headers();
  const pathname = headerStore.get("x-pathname") || "";
  const isAlwaysAccessible = ALWAYS_ACCESSIBLE_PATHS.some(
    (p) => pathname === p || pathname.startsWith(p + "/")
  );

  let ctx;
  try {
    ctx = await getCurrentAccount();
  } catch {
    redirect("/login");
  }

  if (!isAlwaysAccessible) {
    const sub = await verifyAccountSubscription(ctx.accountId, ctx.userId);
    if (!sub.isActive && !sub.isSuperAdmin) {
      redirect("/billing?expired=true");
    }
  }

  return <DashboardShell>{children}</DashboardShell>;
}
