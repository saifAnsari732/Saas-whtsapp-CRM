// ============================================================
// GET /api/v1/broadcasts/{id} — broadcast status + counts
// Backed by Firebase Firestore
// ============================================================

import { getAdminDb } from '@/lib/firebase/admin';
import { requireApiKey } from '@/lib/auth/api-context';
import { ok, fail, toApiErrorResponse } from '@/lib/api/v1/respond';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireApiKey(request, 'broadcasts:send');
    const { id } = await params;

    const db = getAdminDb();
    const doc = await db
      .collection('accounts')
      .doc(ctx.accountId)
      .collection('broadcasts')
      .doc(id)
      .get();

    if (!doc.exists) return fail('not_found', 'Broadcast not found', 404);

    const d = doc.data() || {};
    return ok({
      id: doc.id,
      name: d.name || '',
      template_name: d.template_name || '',
      template_language: d.template_language || 'en_US',
      status: d.status || 'sending',
      total_recipients: d.total_recipients || 0,
      sent_count: d.sent_count || 0,
      delivered_count: d.delivered_count || 0,
      read_count: d.read_count || 0,
      replied_count: d.replied_count || 0,
      failed_count: d.failed_count || 0,
      created_at: d.created_at || new Date().toISOString(),
      updated_at: d.updated_at || new Date().toISOString(),
    });
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
