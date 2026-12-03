import {
  requirePlatformAdmin,
  isPlatformAdmin,
  isRootAdminEmail,
  logAdminAction,
  adminJson,
} from '@/lib/auth/admin-guard';
import { getAdminAuth } from '@/lib/firebase/admin';
import { isValidFirestoreDocId } from '@/lib/security/sanitize';
import {
  evaluateSubscriptionLifecycle,
  generateInvoiceNumber,
} from '@/lib/billing/pricing-engine';

function toIsoSafe(val: any): string {
  if (!val) return new Date().toISOString();
  if (typeof val.toDate === 'function') return val.toDate().toISOString();
  if (typeof val._seconds === 'number') return new Date(val._seconds * 1000).toISOString();
  const d = new Date(val);
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const auth = await requirePlatformAdmin(request);
    if (!auth.ok) return auth.response;
    const { db } = auth;

    const { userId } = await params;
    if (!userId || !isValidFirestoreDocId(userId)) {
      return adminJson({ error: 'Invalid user ID' }, 400);
    }

    const userDoc = await db.collection('users').doc(userId).get();
    if (!userDoc.exists) {
      return adminJson({ error: 'Client profile not found' }, 404);
    }

    const u = userDoc.data() || {};
    const accountId = u.accountId;
    const now = new Date();
    const isAdmin = isPlatformAdmin(u.email, u.role);

    let accData: any = null;
    let walletBalance = 0;
    let walletTransactions: any[] = [];
    let invoices: any[] = [];
    let totalPaid = 0;
    let apiKeys: any[] = [];
    let webhooks: any[] = [];
    let apiLogs: any[] = [];
    let contactsCount = 0;
    let conversationsCount = 0;
    let broadcastsCount = 0;
    let templatesCount = 0;
    let whatsappConfigMeta = {
      configured: false,
      phone_number_id: null as string | null,
      display_phone_number: null as string | null,
      verified_name: null as string | null,
    };

    const apiSummary = {
      total_calls: 0,
      messages_sent: 0,
      template_messages: 0,
      text_messages: 0,
      media_messages: 0,
      failed_calls: 0,
    };

    if (accountId && isValidFirestoreDocId(accountId)) {
      const acctRef = db.collection('accounts').doc(accountId);

      const [
        accDoc,
        walletDoc,
        walletTxSnap,
        ordersSnap,
        keysSnap,
        whSnap,
        logsSnap,
        contactsSize,
        convsSize,
        bcastSize,
        tmplSize,
        waCfgSnap,
      ] = await Promise.all([
        acctRef.get().catch(() => null),
        acctRef.collection('wallet').doc('data').get().catch(() => null),
        acctRef.collection('wallet_transactions').limit(30).get().catch(() => null),
        acctRef.collection('billing_orders').limit(50).get().catch(() => null),
        acctRef.collection('api_keys').get().catch(() => null),
        acctRef.collection('webhook_endpoints').get().catch(() => null),
        acctRef.collection('api_logs').limit(50).get().catch(() => null),
        acctRef.collection('contacts').get().then((s) => s.size).catch(() => 0),
        acctRef.collection('conversations').get().then((s) => s.size).catch(() => 0),
        acctRef.collection('broadcasts').get().then((s) => s.size).catch(() => 0),
        acctRef.collection('templates').get().then((s) => s.size).catch(() => 0),
        acctRef.collection('whatsapp_config').limit(1).get().catch(() => null),
      ]);

      if (accDoc?.exists) accData = accDoc.data();
      if (walletDoc?.exists) walletBalance = Number(walletDoc.data()?.balance) || 0;
      contactsCount = contactsSize;
      conversationsCount = convsSize;
      broadcastsCount = bcastSize;
      templatesCount = tmplSize;

      if (waCfgSnap && !waCfgSnap.empty) {
        const waRaw = waCfgSnap.docs[0].data() || {};
        whatsappConfigMeta = {
          configured: Boolean(waRaw.phone_number_id && (waRaw.access_token || waRaw.encrypted_access_token)),
          phone_number_id: waRaw.phone_number_id || null,
          display_phone_number: waRaw.display_phone_number || waRaw.phone_number || null,
          verified_name: waRaw.verified_name || waRaw.business_name || null,
        };
      }

      if (walletTxSnap && !walletTxSnap.empty) {
        walletTransactions = walletTxSnap.docs
          .map((d) => {
            const w = d.data() || {};
            return {
              id: d.id,
              amount: Number(w.amount || 0),
              type: w.type || 'credit',
              description: w.description || 'Wallet Transaction',
              referenceId: w.referenceId || d.id,
              created_at: toIsoSafe(w.created_at || w.createdAt),
            };
          })
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      }

      if (ordersSnap && !ordersSnap.empty) {
        invoices = ordersSnap.docs
          .map((oDoc) => {
            const d = oDoc.data() || {};
            const meta = d.metadata || {};
            const createdAt = toIsoSafe(d.paidAt || d.createdAt || d.created_at);
            const amountRupees = Number(d.amount || 0) / 100;
            const isPaid = d.status === 'paid';
            if (isPaid) totalPaid += amountRupees;

            const durationMonths =
              Number(meta.duration_months) || (meta.billing_cycle === 'yearly' ? 12 : 1);
            const durationLabel =
              meta.duration_label ||
              (durationMonths === 12
                ? '1 Year (12M)'
                : durationMonths === 1
                  ? '1 Month'
                  : `${durationMonths} Months`);

            return {
              id: oDoc.id,
              amount: amountRupees,
              type: 'debit' as const,
              description:
                d.type === 'wallet_topup'
                  ? 'Wallet Top-up'
                  : `Subscription: ${(d.planName || d.planId || 'essential').toUpperCase()} (${durationLabel})`,
              status: isPaid ? ('success' as const) : d.status === 'failed' ? ('failed' as const) : ('pending' as const),
              created_at: createdAt,
              invoiceNumber:
                d.invoiceNumber || generateInvoiceNumber(d.orderId || oDoc.id, new Date(createdAt)),
              orderId: d.orderId || oDoc.id,
              paymentId: d.paymentId || '',
              planId: d.planId || '',
              planName: d.planName || d.planId || '',
              durationMonths,
              durationLabel,
              durationDiscountPercent: Number(meta.duration_discount_percent || 0),
              durationDiscountAmount: Number(meta.duration_discount_amount || 0) / 100,
              couponDiscountAmount: Number(meta.coupon_discount_amount || 0) / 100,
              grossAmount:
                meta.original_price !== undefined ? Number(meta.original_price) / 100 : amountRupees,
              subtotal:
                meta.final_price !== undefined ? Number(meta.final_price) / 100 : amountRupees,
              discountAmount: Number(meta.discount_amount || 0) / 100,
              gstAmount: Number(meta.gst_amount || 0) / 100,
              couponCode: meta.coupon?.code || '',
              periodStart: d.periodStart || null,
              periodEnd: d.periodEnd || null,
              customerName: d.customerName || u.fullName || u.email || 'Customer',
              customerEmail: d.customerEmail || u.email || '',
            };
          })
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      }

      if (keysSnap && !keysSnap.empty) {
        apiKeys = keysSnap.docs.map((kDoc) => {
          const k = kDoc.data() || {};
          return {
            id: kDoc.id,
            name: k.name || 'API Key',
            key_prefix: k.key_prefix || 'wacrm_live_****',
            scopes: Array.isArray(k.scopes) ? k.scopes : [],
            allowed_ips: Array.isArray(k.allowed_ips) ? k.allowed_ips : [],
            last_used_at: k.last_used_at || null,
            expires_at: k.expires_at || null,
            revoked_at: k.revoked_at || null,
            created_at: toIsoSafe(k.created_at),
          };
        });
      }

      if (whSnap && !whSnap.empty) {
        webhooks = whSnap.docs.map((wDoc) => {
          const w = wDoc.data() || {};
          return {
            id: wDoc.id,
            url: w.url || '',
            events: Array.isArray(w.events) ? w.events : [],
            is_active: w.is_active !== false,
            failure_count: Number(w.failure_count || 0),
            last_delivery_at: w.last_delivery_at || null,
          };
        });
      }

      if (logsSnap && !logsSnap.empty) {
        apiLogs = logsSnap.docs
          .map((lDoc) => {
            const d = lDoc.data() || {};
            const status = Number(d.status || 0);
            const endpoint = String(d.endpoint || '');
            const msgType = String(d.message_type || d.messageType || '').toLowerCase();

            apiSummary.total_calls++;
            if (status >= 200 && status < 300 && endpoint.includes('/messages')) {
              apiSummary.messages_sent++;
              if (msgType === 'template') apiSummary.template_messages++;
              else if (msgType === 'text') apiSummary.text_messages++;
              else if (msgType === 'image' || msgType === 'document' || msgType === 'video') {
                apiSummary.media_messages++;
              }
            } else if (status >= 400) {
              apiSummary.failed_calls++;
            }

            return {
              id: lDoc.id,
              key_name: d.key_name || null,
              method: d.method || 'POST',
              endpoint,
              status,
              to: d.to || null,
              message_type: msgType || null,
              duration_ms: typeof d.duration_ms === 'number' ? d.duration_ms : null,
              error: d.error || null,
              created_at: toIsoSafe(d.created_at),
            };
          })
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      }
    }

    const lifecycle = evaluateSubscriptionLifecycle(accData, now);

    return adminJson({
      client: {
        id: userDoc.id,
        user_id: u.uid || userDoc.id,
        full_name: u.fullName || u.email || 'User',
        email: u.email || '',
        role: u.role || (isAdmin ? 'admin' : 'user'),
        is_admin: isAdmin,
        account_id: accountId || null,
        account_name: accData?.name || u.fullName || 'Workspace',
        status: lifecycle.status,
        client_category: lifecycle.clientCategory,
        is_expiring_soon: lifecycle.isExpiringSoon,
        plan: lifecycle.plan === 'none' ? 'None' : lifecycle.plan,
        duration_months: lifecycle.durationMonths,
        subscription_started_at: lifecycle.startedAt,
        subscription_expires_at: lifecycle.expiresAt,
        trial_ends_at: lifecycle.trialEndsAt,
        days_remaining: lifecycle.daysRemaining,
        created_at: toIsoSafe(u.createdAt || u.created_at),
        wallet_balance: walletBalance,
        total_paid: Math.round(totalPaid * 100) / 100,
      },
      crmCounts: {
        contacts: contactsCount,
        conversations: conversationsCount,
        broadcasts: broadcastsCount,
        templates: templatesCount,
      },
      whatsapp: whatsappConfigMeta,
      invoices,
      walletTransactions,
      apiKeys,
      webhooks,
      apiSummary,
      apiLogs,
    });
  } catch (error) {
    console.error('[Admin Client Detail GET] Error:', error);
    return adminJson({ error: 'Internal Server Error' }, 500);
  }
}

async function deleteCollectionMatches(
  db: FirebaseFirestore.Firestore,
  collectionName: string,
  accountId: string
) {
  const docIds = new Set<string>();
  const [camelSnap, snakeSnap] = await Promise.all([
    db.collection(collectionName).where('accountId', '==', accountId).get().catch(() => null),
    db.collection(collectionName).where('account_id', '==', accountId).get().catch(() => null),
  ]);
  for (const d of camelSnap?.docs || []) docIds.add(d.id);
  for (const d of snakeSnap?.docs || []) docIds.add(d.id);
  const allIds = Array.from(docIds);
  for (let i = 0; i < allIds.length; i += 400) {
    const batch = db.batch();
    for (const docId of allIds.slice(i, i + 400)) {
      batch.delete(db.collection(collectionName).doc(docId));
    }
    await batch.commit().catch(() => {});
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const auth = await requirePlatformAdmin(request);
    if (!auth.ok) return auth.response;
    const { db } = auth;

    const { userId } = await params;
    if (!isValidFirestoreDocId(userId)) {
      return adminJson({ error: 'Invalid user ID' }, 400);
    }

    const url = new URL(request.url);
    const body = await request.json().catch(() => ({}));
    const rawMode = (url.searchParams.get('mode') || body?.mode || 'only_client').toLowerCase();
    const mode: 'only_client' | 'all_history' =
      rawMode === 'all_history' ? 'all_history' : 'only_client';

    const userDoc = await db.collection('users').doc(userId).get();
    if (!userDoc.exists) {
      return adminJson({ error: 'Client not found' }, 404);
    }

    const userData = userDoc.data() || {};
    const targetEmail = String(userData.email || '').trim().toLowerCase();
    const accountId = (userData.accountId || userData.account_id || '') as string;

    if (userId === auth.admin.uid || isRootAdminEmail(targetEmail)) {
      return adminJson({ error: 'Forbidden: Cannot delete SuperAdmin account' }, 403);
    }

    // Step A: Delete client user record + Firebase Auth login
    await db.collection('users').doc(userId).delete().catch(() => {});
    try {
      await getAdminAuth().deleteUser(userId);
    } catch {
      // User may already be absent in Firebase Auth
    }

    // Step B: Full history wipe if mode === 'all_history'
    if (mode === 'all_history' && accountId && isValidFirestoreDocId(accountId)) {
      await db.recursiveDelete(db.collection('accounts').doc(accountId)).catch(() => {});
      await Promise.all([
        db.collection('whatsapp_configs').doc(accountId).delete().catch(() => {}),
        db.collection('whatsapp_configs').doc(userId).delete().catch(() => {}),
        db.collection('business_kyc_submissions').doc(accountId).delete().catch(() => {}),
        deleteCollectionMatches(db, 'orders', accountId),
        deleteCollectionMatches(db, 'api_usage_logs', accountId),
        deleteCollectionMatches(db, 'api_keys', accountId),
        deleteCollectionMatches(db, 'webhooks', accountId),
      ]);
    }

    logAdminAction(db, {
      admin_uid: auth.admin.uid,
      admin_email: auth.admin.email,
      action: mode === 'all_history' ? 'users.delete_all_history' : 'users.delete_only_client',
      target_id: userId,
      details: { mode, email: targetEmail, accountId: accountId || null },
      ip: auth.admin.ip,
    });

    return adminJson({
      success: true,
      mode,
      deleted_user_id: userId,
      deleted_account_id: mode === 'all_history' ? accountId || null : null,
    });
  } catch (error) {
    console.error('[Admin Client Detail DELETE] Error:', error);
    return adminJson({ error: 'Internal Server Error' }, 500);
  }
}
