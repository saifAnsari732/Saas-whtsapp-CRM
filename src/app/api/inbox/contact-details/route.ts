import { NextResponse } from 'next/server';
import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin';
import { getAccountContext } from '@/lib/firebase/auth-helper';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const contactId = url.searchParams.get('contactId');

    if (!contactId) {
      return NextResponse.json({ deals: [], notes: [], tags: [], allTags: [] });
    }

    const accCtx = await getAccountContext(request as any);
    const accountId = accCtx?.accountId;
    const db = getAdminDb();

    let deals: any[] = [];
    let notes: any[] = [];
    let tags: any[] = [];
    let allTags: any[] = [];

    if (accountId) {
      const accRef = db.collection('accounts').doc(accountId);
      const [dealsSnap, notesSnap, allTagsSnap] = await Promise.all([
        accRef.collection('deals').where('contact_id', '==', contactId).get().catch(() => ({ docs: [] } as any)),
        accRef.collection('contact_notes').where('contact_id', '==', contactId).get().catch(() => ({ docs: [] } as any)),
        accRef.collection('tags').get().catch(() => ({ docs: [] } as any)),
      ]);

      deals = dealsSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
      notes = notesSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
      allTags = allTagsSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }));

      // Contact tags
      const contactDoc = await accRef.collection('contacts').doc(contactId).get().catch(() => null);
      if (contactDoc && contactDoc.exists) {
        const cData = contactDoc.data() || {};
        const tagIds = Array.isArray(cData.tags) ? cData.tags : [];
        tags = allTags.filter((t: any) => tagIds.includes(t.id || t.name));
      }
    }

    return NextResponse.json({
      deals,
      notes,
      tags,
      allTags,
    });
  } catch (err: any) {
    return NextResponse.json({ deals: [], notes: [], tags: [], allTags: [], error: err.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const db = getAdminDb();

    let accountId = body.account_id;
    if (!accountId) {
      try {
        const fbContext = await getAccountContext(request as any);
        if (fbContext?.accountId) accountId = fbContext.accountId;
      } catch {}
    }

    if (!accountId) {
      return NextResponse.json({ error: 'No account context found' }, { status: 400 });
    }

    const accRef = db.collection('accounts').doc(accountId);

    if (body.action === 'add_note') {
      const noteData = cleanForFirestore({
        contact_id: body.contact_id,
        account_id: accountId,
        user_id: body.user_id || null,
        note_text: body.note_text,
        created_at: new Date().toISOString(),
      });
      const noteRef = await accRef.collection('contact_notes').add(noteData);
      return NextResponse.json({ note: { id: noteRef.id, ...noteData } });
    }

    if (body.action === 'assign_tag') {
      const contactRef = accRef.collection('contacts').doc(body.contact_id);
      const contactDoc = await contactRef.get();
      if (contactDoc.exists) {
        const currentTags = Array.isArray(contactDoc.data()?.tags) ? contactDoc.data()?.tags : [];
        if (!currentTags.includes(body.tag_id)) {
          await contactRef.update({
            tags: [...currentTags, body.tag_id],
            updated_at: new Date().toISOString(),
          });
        }
      }
      return NextResponse.json({ tag: { id: body.tag_id } });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
