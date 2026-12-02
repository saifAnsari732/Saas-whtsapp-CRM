"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { useSubscription } from "@/hooks/use-subscription";
import { useTotalUnread } from "@/hooks/use-total-unread";
import { useUnreadNotifications } from "@/hooks/use-unread-notifications";
import {
  Bell,
  Bot,
  Code2,
  CreditCard,
  Crown,
  GitBranch,
  LayoutDashboard,
  Lock,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  PlugZap,
  QrCode,
  Radio,
  Settings,
  Shield,
  Smartphone,
  User,
  UserCog,
  Users,
  UsersRound,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import type { AccountRole } from "@/lib/auth/roles";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const SIDEBAR_COLLAPSE_KEY = "techmine_sidebar_collapsed";

const ROLE_CHIP: Record<
  AccountRole,
  { icon: typeof Crown; labelKey: string; className: string }
> = {
  owner: {
    icon: Crown,
    labelKey: "roleOwner",
    className: "border-amber-500/40 bg-amber-500/10 text-amber-500 dark:text-amber-300",
  },
  admin: {
    icon: Shield,
    labelKey: "roleAdmin",
    className: "border-primary/40 bg-primary/10 text-primary",
  },
  agent: {
    icon: UserCog,
    labelKey: "roleAgent",
    className: "border-border bg-muted text-foreground",
  },
  viewer: {
    icon: User,
    labelKey: "roleViewer",
    className: "border-border bg-card text-muted-foreground",
  },
};

interface NavItem {
  href: string;
  labelKey: string;
  directLabel?: string;
  icon: typeof LayoutDashboard;
  beta?: boolean;
}

const navItems: NavItem[] = [
  { href: "/dashboard", labelKey: "dashboard", icon: LayoutDashboard },
  { href: "/dashboard/coexistence", labelKey: "coexistence", icon: Smartphone },
  { href: "/inbox", labelKey: "inbox", icon: MessageSquare },
  { href: "/notifications", labelKey: "notifications", icon: Bell },
  { href: "/contacts", labelKey: "contacts", icon: Users },
  { href: "/pipelines", labelKey: "pipelines", icon: GitBranch },
  { href: "/broadcasts", labelKey: "broadcasts", icon: Radio },
  { href: "/automations", labelKey: "automations", icon: Zap },
  { href: "/flows", labelKey: "flows", icon: Workflow, beta: true },
  { href: "/keyword-flows", labelKey: "keywordFlows", icon: Zap },
  { href: "/dashboard/integrations", labelKey: "integrations", directLabel: "Integrations", icon: PlugZap },
  { href: "/developer", labelKey: "developerApi", icon: Code2 },
  { href: "/billing", labelKey: "billingAndPlans", icon: CreditCard },
  { href: "/agents", labelKey: "aiAgents", icon: Bot },
];

interface SidebarProps {
  /** Controlled on mobile by the Header's hamburger button. Ignored on lg+. */
  open?: boolean;
  onClose?: () => void;
}

export function Sidebar({ open = false, onClose }: SidebarProps) {
  const t = useTranslations("Sidebar");
  const pathname = usePathname();
  const { user, profile, profileLoading, account, accountRole, isSuperAdmin, signOut } = useAuth();
  const { isActive: isSubscriptionActive, loading: subscriptionLoading } = useSubscription();
  const isAccountLocked = !isSuperAdmin && !subscriptionLoading && !isSubscriptionActive;
  const totalUnread = useTotalUnread();
  const unreadNotifications = useUnreadNotifications();

  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === "1") {
        setCollapsed(true);
      }
    } catch {}
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSE_KEY, next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  const showAccountStrip =
    !profileLoading &&
    !!account?.name &&
    account.name !== profile?.full_name;

  // Close mobile drawer when route changes
  useEffect(() => {
    onClose?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Lock body scroll & Escape key handling for mobile drawer
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const utilityNavItems = [
    { href: "/settings", label: t("settings"), icon: Settings, showLock: isAccountLocked },
    ...(isSuperAdmin
      ? [{ href: "/SAIF-ANSARI-ADMIN", label: t("admin") || "Admin", icon: Shield, showLock: false }]
      : []),
    { href: "/profile", label: t("profile") || "Profile", icon: User, showLock: false },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      <button
        type="button"
        aria-label={t("closeMenu")}
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-30 bg-background/70 backdrop-blur-sm transition-opacity lg:hidden",
          open
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0",
        )}
      />

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex h-full w-64 flex-col bg-background border-r border-border text-muted-foreground shadow-xl font-sans",
          "transition-all duration-200 ease-out will-change-transform",
          open ? "translate-x-0" : "-translate-x-full",
          // Desktop: static collapsible rail
          "lg:static lg:z-0 lg:translate-x-0 lg:shadow-none",
          collapsed ? "lg:w-[74px]" : "lg:w-[252px]",
        )}
        aria-label="Primary"
      >
        {/* Top Logo + Collapse Toggle Header */}
        <div
          className={cn(
            "flex h-16 shrink-0 items-center border-b border-border px-3.5",
            collapsed ? "lg:justify-center lg:px-2" : "justify-between gap-2",
          )}
        >
          <Link
            href="/dashboard"
            title="Techmine CRM"
            className={cn(
              "flex items-center min-w-0",
              collapsed ? "lg:hidden" : "flex-1",
            )}
          >
            <img
              src="/techmine-logo.png"
              alt="Techmine CRM"
              className="h-9 w-auto max-w-[165px] object-contain transition-transform hover:scale-[1.02] duration-150"
            />
          </Link>

          {/* Desktop Collapse / Expand Button */}
          <button
            type="button"
            onClick={toggleCollapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden lg:flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4 text-emerald-600" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>

          {/* Mobile Drawer Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label={t("closeMenu")}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Navigation (Clean Hidden Scrollbar) */}
        <nav
          className={cn(
            "flex-1 overflow-y-auto py-3.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            collapsed ? "px-2.5" : "px-3",
          )}
        >
          {/* Quick Actions Section */}
          <div className="mb-3.5 space-y-1.5">
            <Link
              href={isAccountLocked ? "/billing" : "/broadcasts/new"}
              prefetch={true}
              title={isAccountLocked ? "Upgrade to Unlock CRM" : "+ New Campaign"}
              className={cn(
                "flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold text-white shadow-xs transition-all active:scale-[0.98]",
                collapsed ? "lg:px-0 lg:h-10 lg:w-full" : "px-3",
                isAccountLocked
                  ? "bg-red-600 hover:bg-red-700"
                  : "bg-emerald-600 hover:bg-emerald-700",
              )}
            >
              {isAccountLocked ? (
                <>
                  <Lock className="h-4 w-4 shrink-0" />
                  <span className={cn(collapsed && "lg:hidden")}>Upgrade to Unlock CRM</span>
                </>
              ) : (
                <>
                  <Radio className="h-4 w-4 shrink-0" />
                  <span className={cn(collapsed && "lg:hidden")}>+ New Campaign</span>
                </>
              )}
            </Link>

            <Link
              href="/settings?tab=whatsapp"
              prefetch={true}
              title="Cloud API Settings"
              className={cn(
                "flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100/80 hover:bg-slate-200/80 dark:bg-zinc-800/80 dark:hover:bg-zinc-700/80 border border-slate-200/80 dark:border-zinc-700/80 transition-colors",
                collapsed ? "lg:px-0 lg:h-9 lg:w-full" : "px-3",
              )}
            >
              <PlugZap className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span className={cn(collapsed && "lg:hidden")}>Cloud API Settings</span>
              {isAccountLocked && (
                <Lock className={cn("h-3 w-3 text-red-500 ml-auto shrink-0", collapsed && "lg:hidden")} />
              )}
            </Link>

            <Link
              href="/dashboard/coexistence"
              prefetch={true}
              title="QR Scan Connectivity"
              className={cn(
                "flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-slate-100/80 hover:bg-slate-200/80 dark:bg-zinc-800/80 dark:hover:bg-zinc-700/80 border border-slate-200/80 dark:border-zinc-700/80 transition-colors",
                collapsed ? "lg:px-0 lg:h-9 lg:w-full" : "px-3",
              )}
            >
              <QrCode className="h-3.5 w-3.5 text-blue-600 shrink-0" />
              <span className={cn(collapsed && "lg:hidden")}>QR Scan Connectivity</span>
              {isAccountLocked && (
                <Lock className={cn("h-3 w-3 text-red-500 ml-auto shrink-0", collapsed && "lg:hidden")} />
              )}
            </Link>
          </div>

          <div className="my-3 border-t border-border/70" />

          {/* Main Navigation Links */}
          <ul className="flex flex-col gap-1">
            {navItems.map((item) => {
              const label = item.directLabel || t(item.labelKey as string);
              const isActive =
                pathname === item.href ||
                (item.href !== "/dashboard" && pathname.startsWith(item.href));

              const isItemLocked = isAccountLocked && item.href !== "/billing";
              const showUnreadDot =
                item.href === "/inbox" && totalUnread > 0 && !isActive && !isItemLocked;
              const showNotificationBadge =
                item.href === "/notifications" && unreadNotifications > 0 && !isItemLocked;

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    prefetch={true}
                    title={label}
                    className={cn(
                      "relative flex items-center gap-3 rounded-xl py-2 text-[13px] font-semibold transition-all duration-150",
                      collapsed ? "lg:justify-center lg:px-0 lg:h-10" : "px-3",
                      isActive
                        ? "bg-emerald-600 text-white shadow-xs font-bold"
                        : isItemLocked
                        ? "text-muted-foreground/70 hover:bg-muted/80 hover:text-foreground"
                        : "text-muted-foreground hover:bg-muted/80 hover:text-foreground",
                    )}
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    <span className={cn("flex-1 truncate", collapsed && "lg:hidden")}>
                      {label}
                    </span>

                    {isItemLocked && (
                      <Lock className={cn("h-3.5 w-3.5 text-red-400 shrink-0", collapsed && "lg:hidden")} />
                    )}

                    {!isItemLocked && item.beta && (
                      <span
                        aria-label={t("beta")}
                        className={cn(
                          "rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-500 dark:text-amber-300",
                          collapsed && "lg:hidden",
                        )}
                      >
                        {t("beta")}
                      </span>
                    )}

                    {showUnreadDot && (
                      <span
                        aria-label={t("unreadConversations", { count: totalUnread })}
                        className={cn(
                          "relative flex h-2 w-2 shrink-0",
                          collapsed && "lg:absolute lg:top-2 lg:right-2",
                        )}
                      >
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                      </span>
                    )}

                    {showNotificationBadge && (
                      <span
                        aria-label={t("unreadNotifications", { count: unreadNotifications })}
                        className={cn(
                          "flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white shrink-0",
                          collapsed && "lg:absolute lg:top-1.5 lg:right-1.5 lg:h-3.5 lg:min-w-3.5 lg:text-[9px]",
                        )}
                      >
                        {unreadNotifications > 9 ? "9+" : unreadNotifications}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="my-3.5 border-t border-border/70" />

          {/* Bottom Utility Links */}
          <ul className="flex flex-col gap-1">
            {utilityNavItems.map((item) => {
              const isActive = pathname.startsWith(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    prefetch={true}
                    title={item.label}
                    className={cn(
                      "flex items-center gap-3 rounded-xl py-2 text-[13px] font-semibold transition-all duration-150",
                      collapsed ? "lg:justify-center lg:px-0 lg:h-10" : "px-3",
                      isActive
                        ? "bg-emerald-600 text-white shadow-xs font-bold"
                        : "text-muted-foreground hover:bg-muted/80 hover:text-foreground",
                    )}
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    <span className={cn("flex-1 truncate", collapsed && "lg:hidden")}>
                      {item.label}
                    </span>
                    {item.showLock && (
                      <Lock className={cn("h-3.5 w-3.5 text-red-400 shrink-0", collapsed && "lg:hidden")} />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Bottom Profile & Account Section */}
        <div className={cn("shrink-0 border-t border-border", collapsed ? "lg:p-2 p-3" : "p-3")}>
          {showAccountStrip && account?.name && !collapsed ? (
            <div className="mb-2 flex items-center gap-2 px-2.5 text-xs text-muted-foreground">
              <UsersRound className="size-3.5 shrink-0" />
              <span className="truncate" title={account.name}>
                {account.name}
              </span>
              {accountRole
                ? (() => {
                    const meta = ROLE_CHIP[accountRole];
                    const Icon = meta.icon;
                    return (
                      <span
                        className={`ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider ${meta.className}`}
                      >
                        <Icon className="size-3" />
                        {t(meta.labelKey as string)}
                      </span>
                    );
                  })()
                : null}
            </div>
          ) : null}

          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn(
                "flex w-full items-center gap-2.5 rounded-xl py-2 text-left transition-colors hover:bg-muted focus:bg-muted focus:outline-none cursor-pointer",
                collapsed ? "lg:justify-center lg:px-0 px-2.5" : "px-2.5",
              )}
            >
              {(() => {
                const activeEmail = profile?.email || user?.email || "";
                const activeName =
                  profile?.full_name ||
                  user?.displayName ||
                  (activeEmail ? activeEmail.split("@")[0] : t("defaultUser"));
                const rawAvatar = profile?.avatar_url || user?.photoURL || null;
                const activeAvatar =
                  rawAvatar && !rawAvatar.includes("supabase.co") ? rawAvatar : null;
                const userInitial = activeName.charAt(0).toUpperCase();
                return (
                  <>
                    <Avatar className="size-8 shrink-0">
                      {activeAvatar ? (
                        <AvatarImage src={activeAvatar} alt={activeName} />
                      ) : null}
                      <AvatarFallback className="bg-emerald-600/15 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        {userInitial}
                      </AvatarFallback>
                    </Avatar>
                    <div className={cn("min-w-0 flex-1", collapsed && "lg:hidden")}>
                      <p className="truncate text-xs font-bold text-foreground">
                        {activeName}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {activeEmail}
                      </p>
                    </div>
                  </>
                );
              })()}
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              side="top"
              sideOffset={6}
              className="min-w-56 bg-popover text-popover-foreground ring-border"
            >
              <DropdownMenuItem
                render={
                  <Link
                    href="/profile"
                    onClick={onClose}
                    className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
                  />
                }
              >
                <User className="size-4" />
                {t("menuProfile") || "Profile"}
              </DropdownMenuItem>
              <DropdownMenuItem
                render={
                  <Link
                    href="/settings?tab=whatsapp"
                    onClick={onClose}
                    className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
                  />
                }
              >
                <Settings className="size-4" />
                {t("menuSettings")}
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-border" />
              <DropdownMenuItem
                onClick={signOut}
                className="text-popover-foreground focus:bg-accent focus:text-accent-foreground"
              >
                <LogOut className="size-4" />
                {t("menuSignOut")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>
    </>
  );
}
