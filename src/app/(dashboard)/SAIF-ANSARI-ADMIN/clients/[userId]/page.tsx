'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  KeyRound,
  Loader2,
  Lock,
  MessageSquare,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
  Unlock,
  Users,
  Wallet,
  Webhook,
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { openPrintableInvoice } from '@/components/billing/transaction-history';
import { cn } from '@/lib/utils';

export default function AdminClientDetailPage() {
  const params = useParams<{ userId: string }>();
  const router = useRouter();
  const userId = params?.userId;
  const { isSuperAdmin, loading: authLoading } = useAuth();

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);

  const [customTrialDays, setCustomTrialDays] = useState('5');
  const [customCreditAmount, setCustomCreditAmount] = useState('500');
  const [durationMonths, setDurationMonths] = useState<number>(1);
  const [actionLoading, setActionLoading] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteMode, setDeleteMode] = useState<'only_client' | 'all_history'>('only_client');
  const [deleting, setDeleting] = useState(false);

  const loadClientDetail = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json.error || 'Failed to load client details');
        return;
      }
      setData(json);
    } catch {
      setErrorMsg('Network error loading client profile');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!authLoading && isSuperAdmin) {
      void loadClientDetail();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, isSuperAdmin, loadClientDetail]);

  const handleAction = async (
    action: string,
    plan_id?: string,
    days?: number,
    dur?: number
  ) => {
    if (!data?.client?.user_id) return;
    setActionLoading(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: data.client.user_id,
          action,
          plan_id,
          days,
          duration_months: dur,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || 'Action failed');
        return;
      }
      toast.success(`Action [${action}] executed successfully`);
      void loadClientDetail();
    } catch {
      toast.error('Failed to execute admin action');
    } finally {
      setActionLoading(false);
    }
  };

  const handleGrantCredit = async () => {
    if (!data?.client?.user_id || !customCreditAmount) return;
    await handleAction('grant_wallet_credit', customCreditAmount);
  };

  if (authLoading || loading) {
    return (
      <div className="flex flex-col h-[65vh] items-center justify-center space-y-3 font-poppins">
        <Loader2 className="h-8 w-8 text-blue-800 animate-spin" />
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-400">
          Loading Client 360° Details...
        </p>
      </div>
    );
  }

  if (!isSuperAdmin) {
    return (
      <div className="flex flex-col h-[65vh] items-center justify-center space-y-3 max-w-md mx-auto text-center font-poppins">
        <ShieldAlert className="h-10 w-10 text-rose-600" />
        <h1 className="text-xl font-bold">SuperAdmin Access Required</h1>
      </div>
    );
  }

  if (errorMsg || !data?.client) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4 font-poppins">
        <p className="text-sm font-semibold text-rose-600">{errorMsg || 'Client not found'}</p>
        <Link href="/SAIF-ANSARI-ADMIN">
          <Button variant="outline" className="rounded-xl text-xs gap-2 cursor-pointer">
            <ArrowLeft className="h-4 w-4" />
            Back to Admin Portal
          </Button>
        </Link>
      </div>
    );
  }

  const { client, crmCounts, whatsapp, invoices, walletTransactions, apiKeys, webhooks, apiSummary, apiLogs } = data;

  return (
    <div className="space-y-6 max-w-[1500px] mx-auto pb-16 font-poppins">
      {/* Header Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-2">
          <Link
            href="/SAIF-ANSARI-ADMIN"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800 dark:text-blue-400 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Techmine Admin Portal
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {client.full_name}
            </h1>
            <Badge
              variant="outline"
              className={cn(
                'text-[11px] font-semibold capitalize',
                client.status === 'active'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : client.status === 'trial'
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : client.status === 'blocked'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
              )}
            >
              {client.status}
            </Badge>
            <Badge variant="secondary" className="text-[11px] capitalize">
              Plan: {client.plan}
            </Badge>
            {client.is_admin && (
              <Badge className="bg-blue-100 text-blue-800 text-[11px]">Admin</Badge>
            )}
          </div>
          <p className="text-xs text-slate-500">
            {client.email} • Workspace: <span className="font-mono">{client.account_id || 'N/A'}</span> • Joined {new Date(client.created_at).toLocaleDateString()}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadClientDetail()}
            className="rounded-xl text-xs font-semibold border-slate-200 dark:border-zinc-800 gap-1.5 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Client Data
          </Button>
          {!client.is_admin && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                setDeleteMode('only_client');
                setShowDeleteModal(true);
              }}
              className="rounded-xl text-xs font-semibold gap-1.5 cursor-pointer bg-rose-600 hover:bg-rose-700 text-white"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Account
            </Button>
          )}
        </div>
      </div>

      {/* 5 Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-slate-500">Subscription Cycle</p>
            <p className="text-lg font-bold capitalize text-slate-900 dark:text-white mt-0.5">
              {client.plan} ({client.duration_months || 1}M)
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {typeof client.days_remaining === 'number' ? `${client.days_remaining} days left` : '—'}
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-slate-500">Total Paid (INR)</p>
            <p className="text-lg font-bold text-emerald-600 mt-0.5">
              ₹{(client.total_paid || 0).toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {invoices.filter((i: any) => i.status === 'success').length} paid invoices
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-slate-500">Wallet Balance</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              ₹{(client.wallet_balance || 0).toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {walletTransactions.length} transactions
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-slate-500">CRM Data Footprint</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              {crmCounts.contacts} Contacts
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {crmCounts.conversations} Chats • {crmCounts.broadcasts} Broadcasts • {crmCounts.templates} Templates
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-slate-500">External API Sent</p>
            <p className="text-lg font-bold text-blue-800 dark:text-blue-400 mt-0.5">
              {apiSummary.messages_sent} Messages
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {apiSummary.template_messages} Templates • {apiSummary.failed_calls} Errors
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Detailed Tabs */}
      <Tabs defaultValue="overview" className="space-y-5">
        <TabsList className="bg-slate-100 dark:bg-zinc-900 p-1.5 rounded-xl border border-slate-200 dark:border-zinc-800 h-auto flex-wrap">
          <TabsTrigger value="overview" className="rounded-lg text-xs font-semibold gap-2 px-4 py-2 cursor-pointer">
            <Users className="h-4 w-4 text-blue-800" />
            Overview &amp; Controls
          </TabsTrigger>
          <TabsTrigger value="billing" className="rounded-lg text-xs font-semibold gap-2 px-4 py-2 cursor-pointer">
            <CreditCard className="h-4 w-4 text-emerald-600" />
            Billing &amp; Invoices ({invoices.length})
          </TabsTrigger>
          <TabsTrigger value="api" className="rounded-lg text-xs font-semibold gap-2 px-4 py-2 cursor-pointer">
            <Terminal className="h-4 w-4 text-indigo-600" />
            API Keys &amp; Usage Logs ({apiLogs.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: OVERVIEW & ADMIN CONTROLS */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Account & WhatsApp Configuration Summary */}
            <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
              <CardHeader className="border-b border-slate-100 dark:border-zinc-800">
                <CardTitle className="text-base font-bold">Account &amp; WhatsApp Status</CardTitle>
              </CardHeader>
              <CardContent className="p-5 space-y-3 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800">
                  <span className="text-slate-500">User UID</span>
                  <span className="font-mono font-semibold">{client.user_id}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800">
                  <span className="text-slate-500">Account ID</span>
                  <span className="font-mono font-semibold">{client.account_id || 'N/A'}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800">
                  <span className="text-slate-500">Plan Started</span>
                  <span className="font-semibold">
                    {client.subscription_started_at
                      ? new Date(client.subscription_started_at).toLocaleString()
                      : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800">
                  <span className="text-slate-500">Plan Expires</span>
                  <span className="font-semibold">
                    {client.subscription_expires_at
                      ? new Date(client.subscription_expires_at).toLocaleString()
                      : client.trial_ends_at
                        ? `${new Date(client.trial_ends_at).toLocaleString()} (Trial)`
                        : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-zinc-800">
                  <span className="text-slate-500">Cloud API Status</span>
                  <Badge
                    variant="outline"
                    className={
                      whatsapp.configured
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]'
                        : 'bg-slate-100 text-slate-500 text-[10px]'
                    }
                  >
                    {whatsapp.configured ? 'Connected' : 'Not Configured'}
                  </Badge>
                </div>
                {whatsapp.phone_number_id && (
                  <div className="flex justify-between py-1.5">
                    <span className="text-slate-500">Phone Number ID</span>
                    <span className="font-mono font-semibold">{whatsapp.phone_number_id}</span>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* SuperAdmin Controls */}
            <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
              <CardHeader className="border-b border-slate-100 dark:border-zinc-800">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-blue-800" />
                  SuperAdmin Controls
                </CardTitle>
                <CardDescription className="text-xs">
                  All changes take effect immediately and are recorded in Admin Audit Logs.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 space-y-4">
                <div className="flex flex-wrap gap-2">
                  {client.status === 'blocked' ? (
                    <Button
                      size="sm"
                      disabled={actionLoading}
                      onClick={() => void handleAction('unblock')}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs gap-1.5 cursor-pointer"
                    >
                      <Unlock className="h-3.5 w-3.5" />
                      Unblock Client
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={actionLoading}
                      onClick={() => void handleAction('block')}
                      className="border-rose-300 text-rose-700 hover:bg-rose-50 rounded-xl text-xs gap-1.5 cursor-pointer"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Block Client
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actionLoading}
                    onClick={() => void handleAction('toggle_role')}
                    className="rounded-xl text-xs cursor-pointer"
                  >
                    Toggle Role (Current: {client.role})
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
                    />
                    <Button
                      size="sm"
                      disabled={actionLoading}
                      onClick={() =>
                        void handleAction('extend_trial', undefined, Number(customTrialDays) || 5)
                      }
                      className="bg-blue-800 hover:bg-blue-900 text-white rounded-xl h-9 text-xs gap-1.5 cursor-pointer"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      Add Trial Days
                    </Button>
                  </div>
                </div>

                {/* Change Plan */}
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-zinc-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold">Activate / Change Plan</p>
                    <select
                      value={durationMonths}
                      onChange={(e) => setDurationMonths(Number(e.target.value))}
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
                          void handleAction('change_plan', p, undefined, durationMonths)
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
        </TabsContent>

        {/* TAB 2: BILLING & INVOICES */}
        <TabsContent value="billing" className="space-y-6">
          <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
            <CardHeader className="border-b border-slate-100 dark:border-zinc-800">
              <CardTitle className="text-base font-bold">Client Subscription Invoices</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Invoice #</TableHead>
                    <TableHead className="text-xs">Plan &amp; Duration</TableHead>
                    <TableHead className="text-xs">Amount</TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                    <TableHead className="text-xs">Date</TableHead>
                    <TableHead className="text-xs text-right">Tax Invoice</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-xs text-slate-500">
                        No billing invoices found for this client.
                      </TableCell>
                    </TableRow>
                  ) : (
                    invoices.map((inv: any) => (
                      <TableRow key={inv.id}>
                        <TableCell className="font-mono text-xs font-semibold">
                          {inv.invoiceNumber || inv.id}
                        </TableCell>
                        <TableCell className="text-xs">{inv.description}</TableCell>
                        <TableCell className="text-xs font-bold">
                          ₹{(inv.amount || 0).toLocaleString('en-IN')}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={cn(
                              'text-[10px] capitalize',
                              inv.status === 'success'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            )}
                          >
                            {inv.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-[11px] text-slate-500">
                          {new Date(inv.created_at).toLocaleDateString()}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openPrintableInvoice(inv)}
                            className="h-8 rounded-lg text-xs gap-1 cursor-pointer"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
            <CardHeader className="border-b border-slate-100 dark:border-zinc-800">
              <CardTitle className="text-base font-bold">Wallet Transactions</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Description</TableHead>
                    <TableHead className="text-xs">Type</TableHead>
                    <TableHead className="text-xs">Amount</TableHead>
                    <TableHead className="text-xs">Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {walletTransactions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center py-6 text-xs text-slate-500">
                        No wallet transactions yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    walletTransactions.map((w: any) => (
                      <TableRow key={w.id}>
                        <TableCell className="text-xs">{w.description}</TableCell>
                        <TableCell className="text-xs capitalize">{w.type}</TableCell>
                        <TableCell className="text-xs font-bold">₹{w.amount}</TableCell>
                        <TableCell className="text-[11px] text-slate-500">
                          {new Date(w.created_at).toLocaleString()}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: API KEYS & USAGE LOGS */}
        <TabsContent value="api" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* API Keys */}
            <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
              <CardHeader className="border-b border-slate-100 dark:border-zinc-800">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-blue-800" />
                  Client API Keys ({apiKeys.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 dark:divide-zinc-800 p-0">
                {apiKeys.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">No API keys created.</p>
                ) : (
                  apiKeys.map((k: any) => (
                    <div key={k.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-slate-900 dark:text-white">{k.name}</p>
                        <p className="font-mono text-[11px] text-slate-500">{k.key_prefix}••••</p>
                        <div className="flex flex-wrap gap-1">
                          {k.scopes.map((s: string) => (
                            <Badge key={s} variant="secondary" className="font-mono text-[10px]">
                              {s}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={
                          k.revoked_at
                            ? 'text-rose-600 border-rose-200 text-[10px]'
                            : 'text-emerald-700 border-emerald-200 text-[10px]'
                        }
                      >
                        {k.revoked_at ? 'Revoked' : 'Active'}
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Webhooks */}
            <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
              <CardHeader className="border-b border-slate-100 dark:border-zinc-800">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Webhook className="h-4 w-4 text-indigo-600" />
                  Configured Webhooks ({webhooks.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-slate-100 dark:divide-zinc-800 p-0">
                {webhooks.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-500">No webhook endpoints registered.</p>
                ) : (
                  webhooks.map((w: any) => (
                    <div key={w.id} className="p-4 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-mono text-xs font-semibold truncate">{w.url}</p>
                        <Badge
                          variant="outline"
                          className={w.is_active ? 'text-emerald-700 text-[10px]' : 'text-slate-500 text-[10px]'}
                        >
                          {w.is_active ? 'Active' : 'Paused'}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Events: {w.events.join(', ')} • Failures: {w.failure_count}
                      </p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Client API Request Logs */}
          <Card className="rounded-2xl border-slate-200 dark:border-zinc-800 shadow-xs">
            <CardHeader className="border-b border-slate-100 dark:border-zinc-800">
              <CardTitle className="text-base font-bold">Client External API Request Logs (Latest 50)</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Timestamp</TableHead>
                    <TableHead className="text-xs">Key</TableHead>
                    <TableHead className="text-xs">Endpoint</TableHead>
                    <TableHead className="text-xs">Recipient</TableHead>
                    <TableHead className="text-xs">Type</TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                    <TableHead className="text-xs">Latency</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {apiLogs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-xs text-slate-500">
                        No external API requests recorded for this client yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    apiLogs.map((l: any) => (
                      <TableRow key={l.id}>
                        <TableCell className="text-[11px] text-slate-500 whitespace-nowrap">
                          {new Date(l.created_at).toLocaleString()}
                        </TableCell>
                        <TableCell className="text-xs">{l.key_name || 'API Key'}</TableCell>
                        <TableCell className="font-mono text-[11px]">
                          {l.method} {l.endpoint}
                        </TableCell>
                        <TableCell className="font-mono text-xs">{l.to || '—'}</TableCell>
                        <TableCell className="text-xs capitalize">{l.message_type || 'api'}</TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              l.status >= 200 && l.status < 300
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 font-mono text-[10px]'
                                : 'bg-rose-50 text-rose-700 border-rose-200 font-mono text-[10px]'
                            }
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
        </TabsContent>
      </Tabs>

      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-rose-500/10 text-rose-600 shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Delete Client Account
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Choose how to delete <strong className="text-slate-800 dark:text-slate-200">{client.full_name}</strong> ({client.email}). This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setDeleteMode('only_client')}
                className={cn(
                  'w-full text-left rounded-xl border p-3.5 transition-all cursor-pointer',
                  deleteMode === 'only_client'
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 ring-1 ring-blue-600'
                    : 'border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-900'
                )}
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Only Client Account (Keep History)
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Removes user login &amp; profile, while preserving historical chats, broadcasts, invoices, and analytics in workspace.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setDeleteMode('all_history')}
                className={cn(
                  'w-full text-left rounded-xl border p-3.5 transition-all cursor-pointer',
                  deleteMode === 'all_history'
                    ? 'border-rose-600 bg-rose-50/70 dark:bg-rose-950/30 ring-1 ring-rose-600'
                    : 'border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-900'
                )}
              >
                <div className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                  Delete Client + All History (Permanent Wipe)
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Permanently deletes user login, workspace, contacts, chats, broadcasts, templates, WhatsApp API config, and logs.
                </p>
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                disabled={deleting}
                onClick={() => setShowDeleteModal(false)}
                className="rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={deleting}
                onClick={async () => {
                  if (!userId) return;
                  setDeleting(true);
                  try {
                    const res = await fetch(
                      `/api/admin/users/${encodeURIComponent(userId)}?mode=${deleteMode}`,
                      { method: 'DELETE' }
                    );
                    const json = await res.json().catch(() => ({}));
                    if (!res.ok) {
                      toast.error(json.error || 'Failed to delete client');
                      return;
                    }
                    toast.success(
                      deleteMode === 'all_history'
                        ? 'Client account and all history deleted'
                        : 'Client account deleted (history preserved)'
                    );
                    setShowDeleteModal(false);
                    router.push('/SAIF-ANSARI-ADMIN');
                  } catch {
                    toast.error('Failed to delete client');
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
              >
                {deleting ? (
                  <>
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Deleting...
                  </>
                ) : deleteMode === 'all_history' ? (
                  'Confirm Wipe All History'
                ) : (
                  'Confirm Delete Client'
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
