'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useSubscription } from '@/hooks/use-subscription';
import { SubscriptionDetails } from '@/components/profile/subscription-details';
import { PaymentHistory } from '@/components/profile/payment-history';
import { createClient } from '@/lib/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { UserCog, Shield, User as UserIcon, Settings, Edit3 } from 'lucide-react';
import Link from 'next/link';

export default function ProfilePage() {
  const { user, profile, loading, profileLoading, isSuperAdmin } = useAuth();
  const { status, plan, isActive, daysRemaining, trialEndsAt, subscriptionExpiresAt, currentPlanLimits, trialUsage } = useSubscription();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const messagesSent = trialUsage?.messagesSent ?? 0;
  const contactsCount = trialUsage?.contactsCreated ?? 0;
  const messagesLimit = isActive ? (currentPlanLimits?.messages === -1 ? -1 : (currentPlanLimits?.messages || 5000)) : 0;
  const contactsLimit = isActive ? (currentPlanLimits?.contacts === -1 ? -1 : (currentPlanLimits?.contacts || 2500)) : 0;

  useEffect(() => {
    async function fetchTransactions() {
      const accId = profile?.account_id;
      if (!accId) return;
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from('wallet_transactions')
          .select('*')
          .eq('account_id', accId)
          .order('created_at', { ascending: false })
          .limit(10);
        
        if (error) throw error;
        setTransactions(data || []);
      } catch (err) {
        setTransactions([]);
      } finally {
        setIsLoading(false);
      }
    }

    if (profile?.account_id) {
      fetchTransactions();
    } else {
      setIsLoading(false);
    }
  }, [profile?.account_id]);

  if (loading || profileLoading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6 pb-12 animate-pulse">
        <div className="h-8 w-48 bg-slate-200 dark:bg-zinc-800 rounded" />
        <div className="h-32 bg-slate-100 dark:bg-zinc-900 rounded-xl" />
      </div>
    );
  }

  if (!user && !profile) return null;

  const activeEmail = profile?.email || user?.email || '';
  const activeName = profile?.full_name || user?.displayName || (activeEmail ? activeEmail.split('@')[0] : 'User');
  const rawAvatar = profile?.avatar_url || user?.photoURL;
  const activeAvatar = rawAvatar && !rawAvatar.includes('supabase.co') ? rawAvatar : `https://api.dicebear.com/7.x/avataaars/svg?seed=${activeEmail}`;

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Profile</h1>
          <p className="text-muted-foreground mt-1">Manage your account settings and billing</p>
        </div>
        <Link href="/settings?tab=profile">
          <Button variant="outline">
            <Settings className="mr-2 h-4 w-4" />
            Settings
          </Button>
        </Link>
      </div>

      {/* User Info Card */}
      <Card>
        <CardContent className="p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6">
          <div className="relative group">
            <Avatar className="h-24 w-24 border-4 border-background shadow-xl">
              <AvatarImage 
                src={activeAvatar} 
              />
              <AvatarFallback className="text-2xl">{activeName.charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
            <Link 
              href="/settings?tab=profile"
              className="absolute bottom-0 right-0 bg-primary text-primary-foreground p-1.5 rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <Edit3 className="h-4 w-4" />
            </Link>
          </div>
          
          <div className="text-center sm:text-left flex-1 space-y-2">
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <h2 className="text-2xl font-bold">{activeName}</h2>
              <Badge variant="secondary" className="flex items-center gap-1.5 capitalize font-semibold">
                {isSuperAdmin ? <Shield className="h-3.5 w-3.5 text-purple-600" /> : <UserIcon className="h-3.5 w-3.5 text-emerald-600" />}
                {isSuperAdmin ? 'Admin (SuperAdmin)' : 'User'}
              </Badge>
            </div>
            <p className="text-muted-foreground">{activeEmail}</p>
          </div>
        </CardContent>
      </Card>

      {/* Subscription Details */}
      <SubscriptionDetails
        status={status}
        plan={plan}
        daysRemaining={daysRemaining}
        trialEndsAt={trialEndsAt}
        expiresAt={subscriptionExpiresAt}
        limits={currentPlanLimits || {
          messages: 0,
          contacts: 0,
          users: 0,
        }}
      />

      {/* Usage Statistics */}
      <Card>
        <CardContent className="p-6 space-y-6">
          <h3 className="font-semibold">Current Usage</h3>
          
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Messages</span>
              <span className="font-medium">
                {messagesSent} / {messagesLimit === -1 ? 'Unlimited' : `${messagesLimit}${!isActive ? ' (Trial Expired)' : ''}`}
              </span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-zinc-800 rounded-full h-2 overflow-hidden">
              <div
                className="bg-emerald-500 h-2 rounded-full transition-all duration-300"
                style={{ width: `${messagesLimit > 0 ? Math.min(100, (messagesSent / messagesLimit) * 100) : 0}%` }}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Contacts</span>
              <span className="font-medium">
                {contactsCount} / {contactsLimit === -1 ? 'Unlimited' : `${contactsLimit}${!isActive ? ' (Trial Expired)' : ''}`}
              </span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-zinc-800 rounded-full h-2 overflow-hidden">
              <div
                className="bg-emerald-500 h-2 rounded-full transition-all duration-300"
                style={{ width: `${contactsLimit > 0 ? Math.min(100, (contactsCount / contactsLimit) * 100) : 0}%` }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Payment History */}
      {!isLoading && <PaymentHistory transactions={transactions} />}
    </div>
  );
}
