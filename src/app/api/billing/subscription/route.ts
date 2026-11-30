import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { getAdminDb } from '@/lib/firebase/admin';
import { getPlanConfig } from '@/lib/billing/plan-features';
import { evaluateSubscriptionLifecycle } from '@/lib/billing/pricing-engine';

export async function GET(request: Request) {
  try {
    const ctx = await getCurrentAccount(request);
    const db = getAdminDb();

    const ADMIN_EMAILS = [
      'ansarisaifuddin732@gmail.com',
      'kisandeveloper2@gmail.com',
      ...(process.env.ADMIN_EMAILS ? process.env.ADMIN_EMAILS.split(',').map((e) => e.trim().toLowerCase()) : []),
      ...(process.env.NEXT_PUBLIC_ADMIN_EMAILS ? process.env.NEXT_PUBLIC_ADMIN_EMAILS.split(',').map((e) => e.trim().toLowerCase()) : []),
    ];

    const userDoc = await db.collection('users').doc(ctx.userId).get();
    const userData = userDoc.data();

    const isSuperAdmin = Boolean(
      userData?.role === 'admin' ||
        userData?.role === 'superadmin' ||
        (userData?.email && ADMIN_EMAILS.includes(String(userData.email).toLowerCase()))
    );

    const isOwner = ctx.role === 'owner';

    // Platform Admins bypass plan lock & get full Enterprise capabilities
    if (isSuperAdmin) {
      const adminPlanConfig = getPlanConfig('enterprise', false);
      return NextResponse.json({
        status: 'active',
        clientCategory: 'active',
        plan: 'enterprise',
        planConfig: adminPlanConfig,
        durationMonths: 12,
        subscriptionStartedAt: null,
        subscriptionExpiresAt: null,
        trialEndsAt: null,
        daysRemaining: 365,
        isExpiringSoon: false,
        isActive: true,
        isOwner,
        isSuperAdmin: true,
        isTrial: false,
        trialUsage: { messagesSent: 0, contactsCreated: 0, broadcastsSent: 0, templatesUsed: 0 },
        currentPlanLimits: { messages: -1, contacts: -1, users: -1 },
        planFeatures: adminPlanConfig.features,
        blockedFeatures: [],
      });
    }

    const accountDoc = await db.collection('accounts').doc(ctx.accountId).get();
    if (!accountDoc.exists) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404 });
    }

    const account = accountDoc.data() || {};
    account.id = accountDoc.id;

    // Fetch live usage metrics safely
    let contactsCreated = 0;
    let broadcastsSent = 0;
    try {
      const [contactsSnap, broadcastsSnap] = await Promise.all([
        db.collection('accounts').doc(ctx.accountId).collection('contacts').count().get().catch(() => null),
        db.collection('accounts').doc(ctx.accountId).collection('broadcasts').count().get().catch(() => null),
      ]);
      if (contactsSnap) contactsCreated = contactsSnap.data().count || 0;
      if (broadcastsSnap) broadcastsSent = broadcastsSnap.data().count || 0;
    } catch {}

    const trialUsage = {
      messagesSent: 0,
      contactsCreated,
      broadcastsSent,
      templatesUsed: 0,
    };

    // Real-time date-enforced lifecycle evaluation
    const lifecycle = evaluateSubscriptionLifecycle(account);

    // Auto-persist expired status to Firestore when start/expiry date has elapsed
    if (lifecycle.needsDbExpirySync) {
      await db
        .collection('accounts')
        .doc(account.id)
        .update({
          subscriptionStatus: 'expired',
          subscription_status: 'expired',
        })
        .catch(() => {});
    }

    // Ensure trialEndsAt is persisted for new accounts
    if (!account.trialEndsAt && !account.trial_ends_at && lifecycle.trialEndsAt) {
      await db
        .collection('accounts')
        .doc(account.id)
        .update({
          trialEndsAt: lifecycle.trialEndsAt,
          trial_ends_at: lifecycle.trialEndsAt,
        })
        .catch(() => {});
    }

    const isTrial = lifecycle.status === 'trial';
    const planConfig = getPlanConfig(lifecycle.hasPaidPlan ? lifecycle.plan : null, isTrial);

    let blockedFeatures: string[] = [];
    if (!lifecycle.isActive) {
      blockedFeatures = [
        '/dashboard',
        '/inbox',
        '/dashboard/chats',
        '/dashboard/coexistence',
        '/broadcasts',
        '/broadcasts/new',
        '/automations',
        '/flows',
        '/keyword-flows',
        '/developer',
        '/contacts',
        '/pipelines',
        '/agents',
        '/notifications',
      ];
    } else if (!isTrial && lifecycle.hasPaidPlan) {
      if (!planConfig.features.qrCoexistence) blockedFeatures.push('/dashboard/coexistence');
      if (!planConfig.features.broadcasts) blockedFeatures.push('/broadcasts', '/broadcasts/new');
      if (!planConfig.features.automations) blockedFeatures.push('/automations');
      if (!planConfig.features.flows) blockedFeatures.push('/flows', '/keyword-flows');
      if (!planConfig.features.pipelines) blockedFeatures.push('/pipelines');
    }

    const currentPlanLimits = lifecycle.isActive
      ? {
          messages: planConfig.maxMessages,
          contacts: planConfig.maxContacts,
          users: planConfig.maxAgents,
        }
      : { messages: 0, contacts: 0, users: 0 };

    const lockedFeatures = {
      metaApi: false,
      qrCoexistence: false,
      sharedInbox: false,
      broadcasts: false,
      automations: false,
      flows: false,
      aiReply: false,
      pipelines: false,
      templates: false,
      webhooks: false,
      exportContacts: false,
      prioritySupport: false,
    };

    return NextResponse.json({
      status: lifecycle.status,
      clientCategory: lifecycle.clientCategory,
      plan: lifecycle.isActive ? lifecycle.plan : 'none',
      planConfig: lifecycle.isActive ? planConfig : null,
      durationMonths: lifecycle.durationMonths,
      subscriptionStartedAt: lifecycle.startedAt,
      subscriptionExpiresAt: lifecycle.expiresAt,
      trialEndsAt: lifecycle.trialEndsAt,
      daysRemaining: lifecycle.daysRemaining,
      isExpiringSoon: lifecycle.isExpiringSoon,
      isActive: lifecycle.isActive,
      isOwner,
      isSuperAdmin: false,
      isTrial,
      lastInvoiceNumber: account.lastInvoiceNumber || null,
      lastPaymentId: account.lastPaymentId || null,
      trialUsage,
      currentPlanLimits,
      planFeatures: lifecycle.isActive ? planConfig.features : lockedFeatures,
      blockedFeatures,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
