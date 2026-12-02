'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Users,
  CreditCard,
  Clock,
  Activity,
  Search,
  ShieldAlert,
  Check,
  X,
  ShieldCheck,
  Tag,
  Plus,
  Trash2,
  Download,
  RefreshCw,
  Crown,
  CheckCircle2,
  Wallet,
  Lock,
  Unlock,
  Loader2,
  Printer,
  LayoutDashboard,
  Terminal,
  MessageSquare,
  KeyRound,
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { openPrintableInvoice } from '@/components/billing/transaction-history';
import { cn } from '@/lib/utils';

type AdminSection =
  | 'overview'
  | 'clients'
  | 'api_usage'
  | 'billing'
  | 'coupons'
  | 'security';

const SIDEBAR_ITEMS: {
  id: AdminSection;
  label: string;
  desc: string;
  icon: any;
}[] = [
  { id: 'overview', label: 'Overview', desc: 'Executive KPIs', icon: LayoutDashboard },
  { id: 'clients', label: 'Clients & Plans', desc: 'Accounts & controls', icon: Users },
  { id: 'api_usage', label: 'API Usage & Messages', desc: 'Per-client breakdown', icon: Terminal },
  { id: 'billing', label: 'Billing & Invoices', desc: 'Revenue & GST bills', icon: CreditCard },
  { id: 'coupons', label: 'Coupons & Promos', desc: 'Discount codes', icon: Tag },
  { id: 'security', label: 'Security & Audit Logs', desc: 'Firewall & admin logs', icon: ShieldCheck },
];

export default function AdminPage() {
  const { isSuperAdmin, loading: authLoading } = useAuth();
  const [activeSection, setActiveSection] = useState<AdminSection>('overview');

  const [stats, setStats] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [apiUsage, setApiUsage] = useState<{
    summary: any;
    clients: any[];
    recentLogs: any[];
    auditLogs: any[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [apiSearch, setApiSearch] = useState('');
  const [logSearch, setLogSearch] = useState('');

  // Client Detail Modal
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [customCreditAmount, setCustomCreditAmount] = useState('500');
  const [customTrialDays, setCustomTrialDays] = useState('5');
  const [actionDurationMonths, setActionDurationMonths] = useState<number>(1);
  const [actionLoading, setActionLoading] = useState(false);

  // Coupon Form
  const [showCreateCoupon, setShowCreateCoupon] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newDiscountType, setNewDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [newDiscountValue, setNewDiscountValue] = useState('');
  const [newMaxUses, setNewMaxUses] = useState('');
  const [newExpiresAt, setNewExpiresAt] = useState('');
  const [creatingCoupon, setCreatingCoupon] = useState(false);

  const fetchAdminData = async () => {
    try {
      setLoading(true);
      const [statsRes, usersRes, couponsRes, apiUsageRes] = await Promise.all([
        fetch('/api/admin/stats'),
        fetch('/api/admin/users'),
        fetch('/api/admin/coupons'),
        fetch('/api/admin/api-usage'),
      ]);

      if (statsRes.ok) setStats(await statsRes.json());
      if (usersRes.ok) setUsers(await usersRes.json());
      if (couponsRes.ok) {
        const cData = await couponsRes.json();
        setCoupons(cData.coupons || []);
      }
      if (apiUsageRes.ok) {
        setApiUsage(await apiUsageRes.json());
      }
    } catch (err) {
      console.error(err);
      toast.error('Failed to load Admin telemetry');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && isSuperAdmin) {
      void fetchAdminData();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [isSuperAdmin, authLoading]);

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() || !newDiscountValue) {
      toast.error('Please enter coupon code and discount value');
      return;
    }
    setCreatingCoupon(true);
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: newCode.trim(),
          discount_type: newDiscountType,
          discount_value: Number(newDiscountValue),
          max_uses: newMaxUses ? Number(newMaxUses) : null,
          expires_at: newExpiresAt || null,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success(`Coupon ${data.coupon.code} created`);
        setShowCreateCoupon(false);
        setNewCode('');
        setNewDiscountValue('');
        setNewMaxUses('');
        setNewExpiresAt('');
        void fetchAdminData();
      } else {
        toast.error(data.error || 'Failed to create coupon');
      }
    } catch {
      toast.error('Error creating coupon');
    } finally {
      setCreatingCoupon(false);
    }
  };

  const handleToggleCoupon = async (coupon_id: string, current_active: boolean) => {
    try {
      const res = await fetch('/api/admin/coupons', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ coupon_id, is_active: !current_active }),
      });
      if (res.ok) {
        toast.success('Coupon status updated');
        void fetchAdminData();
      } else {
        toast.error('Failed to update coupon');
      }
    } catch {
      toast.error('Failed to update coupon');
    }
  };

  const handleDeleteCoupon = async (coupon_id: string, code: string) => {
    if (!confirm(`Delete coupon '${code}' permanently?`)) return;
    try {
      const res = await fetch(`/api/admin/coupons?id=${encodeURIComponent(coupon_id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        toast.success(`Coupon '${code}' deleted`);
        void fetchAdminData();
      } else {
        toast.error('Failed to delete coupon');
      }
    } catch {
      toast.error('Failed to delete coupon');
    }
  };

  const handleAction = async (
    user_id: string,
    action: string,
    plan_id?: string,
    days?: number,
    duration_months?: number
  ) => {
    setActionLoading(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id, action, plan_id, days, duration_months }),
      });

      if (res.ok) {
        toast.success(`Action [${action}] completed`);
        if (selectedUser && selectedUser.user_id === user_id) {
          setSelectedUser((prev: any) => ({
            ...prev,
            status:
              action === 'block'
                ? 'blocked'
                : action === 'unblock' || action === 'change_plan' || action === 'force_bypass'
                  ? 'active'
                  : action === 'extend_trial'
                    ? 'trial'
                    : prev.status,
            plan: plan_id || prev.plan,
            role: action === 'toggle_role' ? (prev.role === 'admin' ? 'user' : 'admin') : prev.role,
          }));
        }
        void fetchAdminData();
      } else {
        const data = await res.json();
        toast.error(data.error || 'Action failed');
      }
    } catch {
      toast.error('Something went wrong executing action');
    } finally {
      setActionLoading(false);
    }
  };

  const handleGrantCredit = async () => {
    if (!selectedUser || !customCreditAmount) return;
    setActionLoading(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: selectedUser.user_id,
          action: 'grant_wallet_credit',
          plan_id: customCreditAmount,
        }),
      });
      if (res.ok) {
        toast.success(`Granted ₹${customCreditAmount} to ${selectedUser.email}`);
        void fetchAdminData();
      } else {
        const d = await res.json().catch(() => ({}));
        toast.error(d.error || 'Failed to grant credit');
      }
    } catch {
      toast.error('Failed to grant wallet credit');
    } finally {
      setActionLoading(false);
    }
  };

  const exportUsersCSV = () => {
    if (!users || users.length === 0) return;
    const headers = ['User ID', 'Full Name', 'Email', 'Role', 'Status', 'Plan', 'Duration (M)', 'Expires At', 'Wallet Balance (INR)', 'Total Paid (INR)'];
    const rows = users.map((u) => [
      u.user_id || u.id,
      `"${(u.full_name || '').replace(/"/g, '""')}"`,
      u.email || '',
      u.role || 'user',
      u.status || '',
      u.plan || '',
      u.duration_months || 1,
      u.subscription_expires_at || u.trial_ends_at || 'N/A',
      u.wallet_balance || 0,
      u.total_paid || 0,
    ]);
    const csvContent = [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `techmine_clients_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Exported clients CSV');
  };

  if (authLoading || loading) {
    return (
      <div className="flex flex-col h-[65vh] items-center justify-center space-y-4 font-poppins">
        <Loader2 className="h-8 w-8 text-blue-800 animate-spin" />
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">
          Loading Techmine Admin Portal...
        </p>
      </div>
    );
  }

  if (!isSuperAdmin) {
    return (
      <div className="flex flex-col h-[65vh] items-center justify-center space-y-4 max-w-md mx-auto text-center px-4 font-poppins">
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900">
          <ShieldAlert className="h-10 w-10 text-rose-600" />
        </div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">SuperAdmin Access Required</h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Only verified Techmine platform administrators can access this portal.
        </p>
      </div>
    );
  }

  const filteredUsers = users.filter((u) => {
    const q = search.toLowerCase();
    const matchesSearch =
      u.full_name?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.plan?.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || u.status === statusFilter;
    const matchesRole =
      roleFilter === 'all' ||
      (roleFilter === 'admin' && (u.role === 'admin' || u.role === 'superadmin' || u.is_admin)) ||
      (roleFilter === 'user' && u.role !== 'admin' && u.role !== 'superadmin' && !u.is_admin);
    return matchesSearch && matchesStatus && matchesRole;
  });

  const transactions = stats?.recentTransactions || [];
  const apiClients = (apiUsage?.clients || []).filter((c) => {
    const q = apiSearch.toLowerCase();
    if (!q) return true;
    return (
      c.account_name?.toLowerCase().includes(q) ||
      c.owner_email?.toLowerCase().includes(q) ||
      c.account_id?.toLowerCase().includes(q)
    );
  });

  const recentApiLogs = (apiUsage?.recentLogs || []).filter((l) => {
    const q = logSearch.toLowerCase();
    if (!q) return true;
    return (
      l.account_name?.toLowerCase().includes(q) ||
      l.endpoint?.toLowerCase().includes(q) ||
      l.to?.toLowerCase().includes(q) ||
      l.message_type?.toLowerCase().includes(q)
    );
  });

  const auditLogs = apiUsage?.auditLogs || [];
  const activeMeta = SIDEBAR_ITEMS.find((s) => s.id === activeSection)!;

  return (
    <div className="font-poppins max-w-[1600px] mx-auto pb-16">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* ================= LEFT ADMIN SIDEBAR ================= */}
        <aside className="w-full lg:w-64 shrink-0 lg:sticky lg:top-20 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3 shadow-xs">
          <div className="px-3 py-2.5 mb-2 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-800 text-white">
                <Crown className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                  Techmine Admin
                </p>
                <p className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                  SuperAdmin Portal
                </p>
              </div>
            </div>
          </div>

          <nav aria-label="Admin Portal Navigation" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1">
            {SIDEBAR_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={cn(
                    'flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer',
                    isActive
                      ? 'bg-blue-800 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-900 hover:text-slate-900 dark:hover:text-white'
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      isActive ? 'text-white' : 'text-slate-400 dark:text-slate-500'
                    )}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">{item.label}</p>
                    <p
                      className={cn(
                        'text-[10px] truncate hidden lg:block',
                        isActive ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                      )}
                    >
                      {item.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </nav>

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-zinc-800 px-2 hidden lg:block space-y-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void fetchAdminData()}
              className="w-full justify-center gap-1.5 text-xs font-semibold rounded-xl border-slate-200 dark:border-zinc-800 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Sync All Data
            </Button>
          </div>
        </aside>

        {/* ================= RIGHT DEDICATED SECTION CONTENT ================= */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          {/* Section Top Bar */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                {activeMeta.label}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeMeta.desc} • Protected by CSRF Origin Guard, Rate Limiter &amp; Audit Logging
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void fetchAdminData()}
                className="rounded-xl text-xs font-semibold border-slate-200 dark:border-zinc-800 gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-blue-800' : ''}`} />
                Refresh
              </Button>
              {activeSection === 'clients' && (
                <Button
                  size="sm"
                  onClick={exportUsersCSV}
                  className="bg-blue-800 hover:bg-blue-900 text-white rounded-xl text-xs font-semibold gap-1.5 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </Button>
              )}
            </div>
          </div>

          {/* -------------------------------------------------------
              SECTION 1: OVERVIEW
          ------------------------------------------------------- */}
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                  <CardContent className="p-5 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Total Registered Clients</p>
                      <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                        {stats?.totalUsers ?? users.length}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {stats?.trialUsers ?? 0} on Trial • {stats?.expiredUsers ?? 0} Expired • {stats?.blockedUsers ?? 0} Blocked
                      </p>
                    </div>
                    <div className="h-11 w-11 rounded-xl bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-400 flex items-center justify-center">
                      <Users className="h-5 w-5" />
                    </div>
                  </CardContent>
                </Card>

                <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                  <CardContent className="p-5 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Active Paid Subscriptions</p>
                      <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                        {stats?.activeSubscriptions ?? 0}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {stats?.expiringSoonUsers ?? 0} expiring within 7 days
                      </p>
                    </div>
                    <div className="h-11 w-11 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 flex items-center justify-center">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                  </CardContent>
                </Card>

                <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                  <CardContent className="p-5 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Total Platform Revenue</p>
                      <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                        ₹{(stats?.totalRevenue ?? 0).toLocaleString('en-IN')}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {transactions.filter((t: any) => t.status === 'success').length} verified Razorpay orders
                      </p>
                    </div>
                    <div className="h-11 w-11 rounded-xl bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400 flex items-center justify-center">
                      <CreditCard className="h-5 w-5" />
                    </div>
                  </CardContent>
                </Card>

                <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                  <CardContent className="p-5 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Total External API Messages</p>
                      <p className="text-2xl font-bold text-blue-800 dark:text-blue-400 mt-1">
                        {apiUsage?.summary?.totalMessagesSent ?? 0}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {apiUsage?.summary?.totalTemplateMessages ?? 0} Utility/OTP Templates sent
                      </p>
                    </div>
                    <div className="h-11 w-11 rounded-xl bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400 flex items-center justify-center">
                      <MessageSquare className="h-5 w-5" />
                    </div>
                  </CardContent>
                </Card>

                <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                  <CardContent className="p-5 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Total External API Requests</p>
                      <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                        {apiUsage?.summary?.totalApiCalls ?? 0}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {apiUsage?.summary?.totalFailedCalls ?? 0} errors/blocked requests
                      </p>
                    </div>
                    <div className="h-11 w-11 rounded-xl bg-slate-100 text-slate-700 dark:bg-zinc-900 dark:text-slate-300 flex items-center justify-center">
                      <Activity className="h-5 w-5" />
                    </div>
                  </CardContent>
                </Card>

                <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                  <CardContent className="p-5 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Active Client API Keys</p>
                      <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                        {apiUsage?.summary?.totalActiveKeys ?? 0}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        SHA-256 hashed across {apiUsage?.clients?.length ?? 0} workspaces
                      </p>
                    </div>
                    <div className="h-11 w-11 rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 flex items-center justify-center">
                      <KeyRound className="h-5 w-5" />
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Quick Navigation Shortcuts */}
              <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base font-bold">Quick Admin Actions</CardTitle>
                  <CardDescription className="text-xs">
                    Jump directly to any dedicated workspace view from the left sidebar or below.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Button
                    variant="outline"
                    onClick={() => setActiveSection('clients')}
                    className="h-auto p-4 justify-start gap-3 rounded-xl border-slate-200 dark:border-zinc-800 cursor-pointer"
                  >
                    <Users className="h-5 w-5 text-blue-800" />
                    <div className="text-left">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">Manage Clients &amp; Plans</p>
                      <p className="text-[11px] text-slate-500">Block, extend trials, or upgrade plans</p>
                    </div>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setActiveSection('api_usage')}
                    className="h-auto p-4 justify-start gap-3 rounded-xl border-slate-200 dark:border-zinc-800 cursor-pointer"
                  >
                    <Terminal className="h-5 w-5 text-emerald-600" />
                    <div className="text-left">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">Inspect Client API Usage</p>
                      <p className="text-[11px] text-slate-500">Per-client Utility/OTP/Text counts</p>
                    </div>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setActiveSection('security')}
                    className="h-auto p-4 justify-start gap-3 rounded-xl border-slate-200 dark:border-zinc-800 cursor-pointer"
                  >
                    <ShieldCheck className="h-5 w-5 text-indigo-600" />
                    <div className="text-left">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">View Admin Audit Logs</p>
                      <p className="text-[11px] text-slate-500">Track every privileged action &amp; IP</p>
                    </div>
                  </Button>
                </CardContent>
              </Card>
            </div>
          )}

          {/* -------------------------------------------------------
              SECTION 2: CLIENTS & PLANS
          ------------------------------------------------------- */}
          {activeSection === 'clients' && (
            <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
              <CardHeader className="border-b border-slate-100 dark:border-zinc-800 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      placeholder="Search by client name, email, or plan..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-9 h-9 text-xs rounded-xl"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {(['all', 'active', 'trial', 'expired', 'blocked'] as const).map((st) => (
                      <Button
                        key={st}
                        size="sm"
                        variant={statusFilter === st ? 'default' : 'outline'}
                        onClick={() => setStatusFilter(st)}
                        className={cn(
                          'h-8 rounded-lg text-xs capitalize cursor-pointer',
                          statusFilter === st ? 'bg-blue-800 hover:bg-blue-900 text-white' : ''
                        )}
                      >
                        {st}
                      </Button>
                    ))}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Client</TableHead>
                      <TableHead className="text-xs">Plan &amp; Duration</TableHead>
                      <TableHead className="text-xs">Status</TableHead>
                      <TableHead className="text-xs">Expires / Trial</TableHead>
                      <TableHead className="text-xs">Wallet / Paid</TableHead>
                      <TableHead className="text-xs text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredUsers.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-10 text-xs text-slate-500">
                          No clients match your search criteria.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredUsers.map((u) => (
                        <TableRow key={u.id} className="hover:bg-slate-50/80 dark:hover:bg-zinc-900/40 transition-colors">
                          <TableCell>
                            <Link
                              href={`/SAIF-ANSARI-ADMIN/clients/${encodeURIComponent(u.user_id || u.id)}`}
                              className="flex items-center gap-2 group"
                            >
                              <div>
                                <p className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-blue-800 dark:group-hover:text-blue-400 transition-colors flex items-center gap-1.5">
                                  {u.full_name}
                                  {u.is_admin && (
                                    <Badge className="bg-blue-100 text-blue-800 text-[10px]">Admin</Badge>
                                  )}
                                </p>
                                <p className="text-[11px] text-slate-500">{u.email}</p>
                              </div>
                            </Link>
                          </TableCell>
                          <TableCell>
                            <p className="text-xs font-semibold capitalize text-slate-800 dark:text-slate-200">
                              {u.plan}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {u.duration_months ? `${u.duration_months}M cycle` : 'Trial'}
                            </p>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={cn(
                                'text-[10px] font-semibold capitalize',
                                u.status === 'active'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : u.status === 'trial'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : u.status === 'blocked'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : 'bg-slate-100 text-slate-600 border-slate-200'
                              )}
                            >
                              {u.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-slate-600 dark:text-slate-400">
                            {u.subscription_expires_at
                              ? new Date(u.subscription_expires_at).toLocaleDateString()
                              : u.trial_ends_at
                                ? new Date(u.trial_ends_at).toLocaleDateString()
                                : 'N/A'}
                            {typeof u.days_remaining === 'number' && (
                              <span className="block text-[10px] text-slate-400">
                                {u.days_remaining}d left
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              ₹{(u.wallet_balance || 0).toLocaleString('en-IN')}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              Paid: ₹{(u.total_paid || 0).toLocaleString('en-IN')}
                            </p>
                          </TableCell>
                          <TableCell className="text-right">
                            <Link href={`/SAIF-ANSARI-ADMIN/clients/${encodeURIComponent(u.user_id || u.id)}`}>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 rounded-lg text-xs font-semibold cursor-pointer gap-1.5 hover:border-blue-800 hover:text-blue-800"
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                                View Details
                              </Button>
                            </Link>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* -------------------------------------------------------
              SECTION 3: API USAGE & MESSAGES PER CLIENT
          ------------------------------------------------------- */}
          {activeSection === 'api_usage' && (
            <div className="space-y-6">
              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
                <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                  <CardContent className="p-4">
                    <p className="text-[11px] font-medium text-slate-500">Total API Calls</p>
                    <p className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                      {apiUsage?.summary?.totalApiCalls ?? 0}
                    </p>
                  </CardContent>
                </Card>
                <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                  <CardContent className="p-4">
                    <p className="text-[11px] font-medium text-slate-500">Messages Sent (2xx)</p>
                    <p className="text-xl font-bold text-emerald-600 mt-0.5">
                      {apiUsage?.summary?.totalMessagesSent ?? 0}
                    </p>
                  </CardContent>
                </Card>
                <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                  <CardContent className="p-4">
                    <p className="text-[11px] font-medium text-slate-500">Utility / OTP Templates</p>
                    <p className="text-xl font-bold text-blue-800 dark:text-blue-400 mt-0.5">
                      {apiUsage?.summary?.totalTemplateMessages ?? 0}
                    </p>
                  </CardContent>
                </Card>
                <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                  <CardContent className="p-4">
                    <p className="text-[11px] font-medium text-slate-500">Failed / Blocked</p>
                    <p className="text-xl font-bold text-rose-600 mt-0.5">
                      {apiUsage?.summary?.totalFailedCalls ?? 0}
                    </p>
                  </CardContent>
                </Card>
                <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                  <CardContent className="p-4">
                    <p className="text-[11px] font-medium text-slate-500">Active API Keys</p>
                    <p className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                      {apiUsage?.summary?.totalActiveKeys ?? 0}
                    </p>
                  </CardContent>
                </Card>
              </div>

              {/* Per-Client API Usage Breakdown Table */}
              <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                <CardHeader className="border-b border-slate-100 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base font-bold">Per-Client API Usage &amp; Messages Sent</CardTitle>
                    <CardDescription className="text-xs">
                      Breakdown of external API messages dispatched per client workspace (Utility/OTP templates, text, media, failures).
                    </CardDescription>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      placeholder="Filter client workspace..."
                      value={apiSearch}
                      onChange={(e) => setApiSearch(e.target.value)}
                      className="pl-9 h-9 text-xs rounded-xl"
                    />
                  </div>
                </CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Client Workspace</TableHead>
                        <TableHead className="text-xs">Active Keys</TableHead>
                        <TableHead className="text-xs">Total API Calls</TableHead>
                        <TableHead className="text-xs">Messages Sent</TableHead>
                        <TableHead className="text-xs">Utility / OTP Templates</TableHead>
                        <TableHead className="text-xs">Text / Media</TableHead>
                        <TableHead className="text-xs">Failed</TableHead>
                        <TableHead className="text-xs">Last Activity</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {apiClients.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={8} className="text-center py-8 text-xs text-slate-500">
                            No external API activity recorded yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        apiClients.map((c) => (
                          <TableRow key={c.account_id}>
                            <TableCell>
                              <p className="text-xs font-bold text-slate-900 dark:text-white">{c.account_name}</p>
                              <p className="text-[11px] text-slate-500">{c.owner_email}</p>
                            </TableCell>
                            <TableCell className="text-xs font-semibold">
                              <Badge variant="secondary" className="font-mono text-[10px]">
                                {c.active_keys} Keys • {c.webhooks_count} WH
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs font-bold text-slate-900 dark:text-white">
                              {c.total_calls}
                            </TableCell>
                            <TableCell className="text-xs font-bold text-emerald-600">
                              {c.messages_sent}
                            </TableCell>
                            <TableCell className="text-xs font-semibold text-blue-800 dark:text-blue-400">
                              {c.template_messages}
                            </TableCell>
                            <TableCell className="text-xs text-slate-600 dark:text-slate-400">
                              {c.text_messages} text / {c.media_messages} media
                            </TableCell>
                            <TableCell className="text-xs font-semibold text-rose-600">
                              {c.failed_calls}
                            </TableCell>
                            <TableCell className="text-[11px] text-slate-500">
                              {c.last_call_at ? new Date(c.last_call_at).toLocaleString() : 'Never'}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              {/* Cross-Client Live Request Logs */}
              <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                <CardHeader className="border-b border-slate-100 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base font-bold">Cross-Client API Request Logs</CardTitle>
                    <CardDescription className="text-xs">
                      Newest 100 external API calls across all clients.
                    </CardDescription>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      placeholder="Filter phone, type, or endpoint..."
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      className="pl-9 h-9 text-xs rounded-xl"
                    />
                  </div>
                </CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Time</TableHead>
                        <TableHead className="text-xs">Client</TableHead>
                        <TableHead className="text-xs">Endpoint</TableHead>
                        <TableHead className="text-xs">Recipient</TableHead>
                        <TableHead className="text-xs">Type</TableHead>
                        <TableHead className="text-xs">Status</TableHead>
                        <TableHead className="text-xs">Latency</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recentApiLogs.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center py-8 text-xs text-slate-500">
                            No matching API logs found.
                          </TableCell>
                        </TableRow>
                      ) : (
                        recentApiLogs.map((l) => (
                          <TableRow key={`${l.account_id}-${l.id}`}>
                            <TableCell className="text-[11px] text-slate-500 whitespace-nowrap">
                              {new Date(l.created_at).toLocaleString()}
                            </TableCell>
                            <TableCell className="text-xs font-semibold text-slate-900 dark:text-white">
                              {l.account_name}
                            </TableCell>
                            <TableCell className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                              {l.method} {l.endpoint}
                            </TableCell>
                            <TableCell className="font-mono text-xs text-slate-600 dark:text-slate-400">
                              {l.to || '—'}
                            </TableCell>
                            <TableCell className="text-xs capitalize">
                              <Badge variant="outline" className="text-[10px]">
                                {l.message_type || 'api'}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={cn(
                                  'font-mono text-[10px]',
                                  l.status >= 200 && l.status < 300
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-rose-50 text-rose-700 border-rose-200'
                                )}
                              >
                                {l.status}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono text-[11px] text-slate-500">
                              {l.duration_ms != null ? `${l.duration_ms}ms` : '—'}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          )}

          {/* -------------------------------------------------------
              SECTION 4: BILLING & INVOICES
          ------------------------------------------------------- */}
          {activeSection === 'billing' && (
            <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
              <CardHeader className="border-b border-slate-100 dark:border-zinc-800">
                <CardTitle className="text-base font-bold">Client Billing Orders &amp; Tax Invoices</CardTitle>
                <CardDescription className="text-xs">
                  Total Revenue: ₹{(stats?.totalRevenue ?? 0).toLocaleString('en-IN')} across {transactions.length} transactions
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Invoice #</TableHead>
                      <TableHead className="text-xs">Client</TableHead>
                      <TableHead className="text-xs">Description</TableHead>
                      <TableHead className="text-xs">Amount</TableHead>
                      <TableHead className="text-xs">Status</TableHead>
                      <TableHead className="text-xs">Date</TableHead>
                      <TableHead className="text-xs text-right">Tax Invoice</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {transactions.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center py-8 text-xs text-slate-500">
                          No billing orders found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      transactions.map((tx: any) => (
                        <TableRow key={tx.id}>
                          <TableCell className="font-mono text-xs font-semibold">
                            {tx.invoiceNumber || tx.id}
                          </TableCell>
                          <TableCell>
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">{tx.account_name || tx.customerName}</p>
                            <p className="text-[11px] text-slate-500">{tx.user_email}</p>
                          </TableCell>
                          <TableCell className="text-xs text-slate-700 dark:text-slate-300">
                            {tx.description}
                          </TableCell>
                          <TableCell className="text-xs font-bold text-slate-900 dark:text-white">
                            ₹{(tx.amount || 0).toLocaleString('en-IN')}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={cn(
                                'text-[10px] capitalize',
                                tx.status === 'success'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : tx.status === 'failed'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                              )}
                            >
                              {tx.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-[11px] text-slate-500">
                            {new Date(tx.created_at).toLocaleDateString()}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openPrintableInvoice(tx)}
                              className="h-8 rounded-lg text-xs gap-1 cursor-pointer"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Invoice
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* -------------------------------------------------------
              SECTION 5: COUPONS & PROMOS
          ------------------------------------------------------- */}
          {activeSection === 'coupons' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">
                  Manage promotional discount coupons usable on Razorpay subscription checkouts.
                </p>
                <Button
                  size="sm"
                  onClick={() => setShowCreateCoupon((v) => !v)}
                  className="bg-blue-800 hover:bg-blue-900 text-white rounded-xl text-xs font-semibold gap-1.5 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  {showCreateCoupon ? 'Cancel' : 'New Coupon'}
                </Button>
              </div>

              {showCreateCoupon && (
                <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                  <CardHeader>
                    <CardTitle className="text-sm font-bold">Create Promo Coupon</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleCreateCoupon} className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                      <Input
                        placeholder="CODE (e.g. LAUNCH25)"
                        value={newCode}
                        onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                        className="font-mono text-xs h-9 rounded-xl"
                      />
                      <select
                        value={newDiscountType}
                        onChange={(e) => setNewDiscountType(e.target.value as 'percentage' | 'fixed')}
                        className="h-9 rounded-xl border border-input bg-background px-3 text-xs"
                      >
                        <option value="percentage">Percentage (%)</option>
                        <option value="fixed">Fixed (₹)</option>
                      </select>
                      <Input
                        type="number"
                        placeholder="Discount value"
                        value={newDiscountValue}
                        onChange={(e) => setNewDiscountValue(e.target.value)}
                        className="text-xs h-9 rounded-xl"
                      />
                      <Input
                        type="number"
                        placeholder="Max uses (optional)"
                        value={newMaxUses}
                        onChange={(e) => setNewMaxUses(e.target.value)}
                        className="text-xs h-9 rounded-xl"
                      />
                      <Button
                        type="submit"
                        disabled={creatingCoupon}
                        className="bg-blue-800 hover:bg-blue-900 text-white rounded-xl h-9 text-xs font-semibold cursor-pointer"
                      >
                        {creatingCoupon ? 'Saving...' : 'Create Coupon'}
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              )}

              <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                <CardContent className="p-0 overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Code</TableHead>
                        <TableHead className="text-xs">Discount</TableHead>
                        <TableHead className="text-xs">Usage</TableHead>
                        <TableHead className="text-xs">Status</TableHead>
                        <TableHead className="text-xs text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {coupons.map((c: any) => (
                        <TableRow key={c.id}>
                          <TableCell className="font-mono text-xs font-bold">{c.code}</TableCell>
                          <TableCell className="text-xs">
                            {c.discount_type === 'percentage'
                              ? `${c.discount_value}% OFF`
                              : `₹${c.discount_value} OFF`}
                          </TableCell>
                          <TableCell className="text-xs text-slate-500">
                            {c.used_count || 0} {c.max_uses ? `/ ${c.max_uses}` : 'uses'}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={
                                c.is_active
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]'
                                  : 'bg-slate-100 text-slate-500 text-[10px]'
                              }
                            >
                              {c.is_active ? 'Active' : 'Paused'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right space-x-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleToggleCoupon(c.id, c.is_active)}
                              className="h-8 text-xs rounded-lg cursor-pointer"
                            >
                              {c.is_active ? 'Pause' : 'Enable'}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDeleteCoupon(c.id, c.code)}
                              className="h-8 text-xs rounded-lg text-rose-600 border-rose-200 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          )}

          {/* -------------------------------------------------------
              SECTION 6: SECURITY & AUDIT LOGS
          ------------------------------------------------------- */}
          {activeSection === 'security' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/20">
                  <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    Server-Side Admin Gate
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                    `/SAIF-ANSARI-ADMIN/layout.tsx` verifies Firebase session &amp; SuperAdmin role on the server before rendering any page.
                  </p>
                </div>
                <div className="p-4 rounded-2xl border border-blue-200 bg-blue-50/50 dark:bg-blue-950/20">
                  <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Lock className="h-4 w-4 text-blue-700" />
                    CSRF + Rate Limiter + Edge WAF
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                    Cross-origin mutations blocked (`403`), flood-throttled (`20 writes/min`), SQLi/XSS blocked (`400`).
                  </p>
                </div>
                <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/50 dark:bg-amber-950/20">
                  <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-amber-700" />
                    Root Admin &amp; ID Guards
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                    Root superadmins cannot be blocked/demoted, and Firestore doc IDs are validated against path traversal.
                  </p>
                </div>
              </div>

              <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
                <CardHeader className="border-b border-slate-100 dark:border-zinc-800">
                  <CardTitle className="text-base font-bold">Immutable Admin Audit Trail</CardTitle>
                  <CardDescription className="text-xs">
                    Every SuperAdmin mutation across users, plans, wallet credits, and coupons is permanently recorded.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Timestamp</TableHead>
                        <TableHead className="text-xs">Admin</TableHead>
                        <TableHead className="text-xs">Action</TableHead>
                        <TableHead className="text-xs">Target ID</TableHead>
                        <TableHead className="text-xs">IP Address</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {auditLogs.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center py-8 text-xs text-slate-500">
                            No admin audit logs recorded yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        auditLogs.map((log: any) => (
                          <TableRow key={log.id}>
                            <TableCell className="text-[11px] text-slate-500 whitespace-nowrap">
                              {new Date(log.created_at).toLocaleString()}
                            </TableCell>
                            <TableCell className="text-xs font-semibold text-slate-900 dark:text-white">
                              {log.admin_email}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className="font-mono text-[10px]">
                                {log.action}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono text-[11px] text-slate-600">
                              {log.target_id}
                            </TableCell>
                            <TableCell className="font-mono text-[11px] text-slate-500">
                              {log.ip || 'unknown'}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>

      {/* ================= CLIENT MANAGEMENT MODAL ================= */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <Card className="w-full max-w-xl rounded-2xl border-slate-200 dark:border-zinc-800 shadow-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-zinc-950">
            <CardHeader className="border-b border-slate-100 dark:border-zinc-800 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold">{selectedUser.full_name}</CardTitle>
                <CardDescription className="text-xs">{selectedUser.email}</CardDescription>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSelectedUser(null)}
                className="h-8 w-8 p-0 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="p-5 space-y-5">
              {/* Block / Unblock & Role */}
              <div className="flex flex-wrap gap-2">
                {selectedUser.status === 'blocked' ? (
                  <Button
                    size="sm"
                    disabled={actionLoading}
                    onClick={() => void handleAction(selectedUser.user_id, 'unblock')}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs gap-1.5 cursor-pointer"
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    Unblock Account
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actionLoading}
                    onClick={() => void handleAction(selectedUser.user_id, 'block')}
                    className="border-rose-300 text-rose-700 hover:bg-rose-50 rounded-xl text-xs gap-1.5 cursor-pointer"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Block Account
                  </Button>
                )}

                <Button
                  size="sm"
                  variant="outline"
                  disabled={actionLoading}
                  onClick={() => void handleAction(selectedUser.user_id, 'toggle_role')}
                  className="rounded-xl text-xs gap-1.5 cursor-pointer"
                >
                  Toggle Role ({selectedUser.role})
                </Button>
              </div>

              {/* Extend Trial */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 space-y-2">
                <p className="text-xs font-bold">Extend Free Trial</p>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    value={customTrialDays}
                    onChange={(e) => setCustomTrialDays(e.target.value)}
                    className="h-9 text-xs w-28 rounded-xl"
                    placeholder="Days"
                  />
                  <Button
                    size="sm"
                    disabled={actionLoading}
                    onClick={() =>
                      void handleAction(
                        selectedUser.user_id,
                        'extend_trial',
                        undefined,
                        Number(customTrialDays) || 5
                      )
                    }
                    className="bg-blue-800 hover:bg-blue-900 text-white rounded-xl h-9 text-xs gap-1.5 cursor-pointer"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    Add Days
                  </Button>
                </div>
              </div>

              {/* Change Subscription Plan + Duration */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold">Activate / Change Subscription Plan</p>
                  <select
                    value={actionDurationMonths}
                    onChange={(e) => setActionDurationMonths(Number(e.target.value))}
                    className="h-8 rounded-lg border border-input bg-background px-2 text-xs font-semibold"
                  >
                    <option value={1}>1 Month</option>
                    <option value={3}>3 Months</option>
                    <option value={6}>6 Months</option>
                    <option value={12}>1 Year (12M)</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['coexistence', 'essential', 'growth', 'allinone'] as const).map((p) => (
                    <Button
                      key={p}
                      size="sm"
                      variant="outline"
                      disabled={actionLoading}
                      onClick={() =>
                        void handleAction(
                          selectedUser.user_id,
                          'change_plan',
                          p,
                          undefined,
                          actionDurationMonths
                        )
                      }
                      className="rounded-xl text-xs capitalize cursor-pointer"
                    >
                      <Check className="h-3 w-3 mr-1 text-emerald-600" />
                      {p}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Grant Wallet Credit */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 space-y-2">
                <p className="text-xs font-bold">Grant Bonus Wallet Credit (INR)</p>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    value={customCreditAmount}
                    onChange={(e) => setCustomCreditAmount(e.target.value)}
                    className="h-9 text-xs w-32 rounded-xl"
                    placeholder="500"
                  />
                  <Button
                    size="sm"
                    disabled={actionLoading}
                    onClick={() => void handleGrantCredit()}
                    className="bg-blue-800 hover:bg-blue-900 text-white rounded-xl h-9 text-xs gap-1.5 cursor-pointer"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    Grant ₹{customCreditAmount}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
