import {
  requirePlatformAdmin,
  adminJson,
} from '@/lib/auth/admin-guard';

interface ClientApiSummary {
  account_id: string;
  account_name: string;
  owner_email: string;
  active_keys: number;
  webhooks_count: number;
  total_calls: number;
  messages_sent: number;
  template_messages: number;
  text_messages: number;
  media_messages: number;
  failed_calls: number;
  last_call_at: string | null;
}

interface GlobalApiLogItem {
  id: string;
  account_id: string;
  account_name: string;
  key_name: string | null;
  method: string;
  endpoint: string;
  status: number;
  to: string | null;
  message_type: string | null;
  duration_ms: number | null;
  error: string | null;
  created_at: string;
}

function toIsoSafe(val: any): string {
  if (!val) return new Date().toISOString();
  if (typeof val.toDate === 'function') return val.toDate().toISOString();
  if (typeof val._seconds === 'number') return new Date(val._seconds * 1000).toISOString();
  const d = new Date(val);
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

export async function GET(request: Request) {
  try {
    const auth = await requirePlatformAdmin(request);
    if (!auth.ok) return auth.response;
    const { db } = auth;

    const [accountsSnap, usersSnap, auditSnap] = await Promise.all([
      db.collection('accounts').get().catch(() => ({ docs: [] } as any)),
      db.collection('users').get().catch(() => ({ docs: [] } as any)),
      db
        .collection('admin_audit_logs')
        .orderBy('created_at', 'desc')
        .limit(50)
        .get()
        .catch(() => ({ docs: [] } as any)),
    ]);

    const ownerByAccount = new Map<string, { email: string; name: string }>();
    const userDocs = usersSnap?.docs || [];
    for (const uDoc of userDocs) {
      const u = uDoc.data?.() || {};
      if (u.accountId && !ownerByAccount.has(u.accountId)) {
        ownerByAccount.set(u.accountId, {
          email: u.email || 'N/A',
          name: u.fullName || u.email || 'Client',
        });
      }
    }

    const accountDocs = accountsSnap?.docs || [];
    const recentLogs: GlobalApiLogItem[] = [];

    const clients: ClientApiSummary[] = await Promise.all(
      accountDocs.map(async (accDoc: any) => {
        const accData = accDoc.data?.() || {};
        const accId = accDoc.id;
        const owner = ownerByAccount.get(accId);
        const accName = accData.name || owner?.name || 'Workspace';
        const accRef = db.collection('accounts').doc(accId);

        const [logsSnap, keysSnap, whSnap] = await Promise.all([
          accRef.collection('api_logs').limit(100).get().catch(() => null),
          accRef.collection('api_keys').get().catch(() => null),
          accRef.collection('webhook_endpoints').get().catch(() => null),
        ]);

        let activeKeys = 0;
        const nowMs = Date.now();
        (keysSnap?.docs || []).forEach((kDoc: any) => {
          const k = kDoc.data?.() || {};
          const expired = k.expires_at && new Date(k.expires_at).getTime() <= nowMs;
          if (!k.revoked_at && !expired) {
            activeKeys++;
          }
        });

        const webhooksCount = (whSnap?.docs || []).filter(
          (wDoc: any) => wDoc.data?.()?.is_active !== false
        ).length;

        let totalCalls = 0;
        let messagesSent = 0;
        let templateMessages = 0;
        let textMessages = 0;
        let mediaMessages = 0;
        let failedCalls = 0;
        let lastCallAt: string | null = null;

        (logsSnap?.docs || []).forEach((lDoc: any) => {
          const d = lDoc.data?.() || {};
          totalCalls++;
          const status = Number(d.status || 0);
          const endpoint = String(d.endpoint || '');
          const msgType = String(d.message_type || d.messageType || '').toLowerCase();
          const createdAt = toIsoSafe(d.created_at);

          if (!lastCallAt || new Date(createdAt).getTime() > new Date(lastCallAt).getTime()) {
            lastCallAt = createdAt;
          }

          if (status >= 200 && status < 300 && endpoint.includes('/messages')) {
            messagesSent++;
            if (msgType === 'template') templateMessages++;
            else if (msgType === 'text') textMessages++;
            else if (msgType === 'image' || msgType === 'document' || msgType === 'video') {
              mediaMessages++;
            }
          } else if (status >= 400) {
            failedCalls++;
          }

          recentLogs.push({
            id: lDoc.id,
            account_id: accId,
            account_name: accName,
            key_name: d.key_name || null,
            method: d.method || 'POST',
            endpoint,
            status,
            to: d.to || null,
            message_type: msgType || null,
            duration_ms: typeof d.duration_ms === 'number' ? d.duration_ms : null,
            error: d.error || null,
            created_at: createdAt,
          });
        });

        return {
          account_id: accId,
          account_name: accName,
          owner_email: owner?.email || accData.email || 'N/A',
          active_keys: activeKeys,
          webhooks_count: webhooksCount,
          total_calls: totalCalls,
          messages_sent: messagesSent,
          template_messages: templateMessages,
          text_messages: textMessages,
          media_messages: mediaMessages,
          failed_calls: failedCalls,
          last_call_at: lastCallAt,
        };
      })
    );

    clients.sort((a, b) => b.total_calls - a.total_calls);
    recentLogs.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    const summary = {
      totalApiCalls: clients.reduce((sum, c) => sum + c.total_calls, 0),
      totalMessagesSent: clients.reduce((sum, c) => sum + c.messages_sent, 0),
      totalTemplateMessages: clients.reduce((sum, c) => sum + c.template_messages, 0),
      totalFailedCalls: clients.reduce((sum, c) => sum + c.failed_calls, 0),
      totalActiveKeys: clients.reduce((sum, c) => sum + c.active_keys, 0),
    };

    const auditLogs = (auditSnap?.docs || []).map((aDoc: any) => ({
      id: aDoc.id,
      ...(aDoc.data?.() || {}),
    }));

    return adminJson({
      summary,
      clients,
      recentLogs: recentLogs.slice(0, 100),
      auditLogs,
    });
  } catch (error) {
    console.error('[Admin API Usage GET] Error:', error);
    return adminJson({ error: 'Internal Server Error' }, 500);
  }
}
