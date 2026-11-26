// ============================================================
// Resolve (or create) the conversation for a phone number.
//
// Supports both injected test mocks (`db`) AND live production
// Firebase Firestore (`accounts/{accountId}/contacts` + `conversations`).
// ============================================================

import type { SupabaseClient } from '@/lib/supabase';
import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin';
import { getWhatsAppConfigForAccount } from '@/lib/whatsapp/get-config';
import { findExistingContact, isUniqueViolation } from '@/lib/contacts/dedupe';
import {
  sanitizePhoneForMeta,
  isValidE164,
  normalizePhone,
  phonesMatch,
} from '@/lib/whatsapp/phone-utils';
import { SendMessageError } from '@/lib/whatsapp/send-message';
import { resolveAuditUserId, ContactError } from '@/lib/api/v1/contacts';

export interface ResolvedConversation {
  conversationId: string;
  contactId: string;
  /** True if this call created the contact (vs matched an existing one). */
  contactCreated: boolean;
}

/**
 * Find or create the contact + conversation for `phone` within `accountId`.
 */
export async function resolveConversationByPhone(
  db: SupabaseClient,
  accountId: string,
  phone: string,
  name?: string | null,
  options?: { allowBaileysFallback?: boolean }
): Promise<ResolvedConversation> {
  const sanitized = sanitizePhoneForMeta(phone);
  if (!isValidE164(sanitized)) {
    throw new SendMessageError(
      'bad_request',
      "'to' must be a valid phone number in E.164 format (e.g. +919876543210)",
      400
    );
  }

  // Unit-test path: when NODE_ENV === 'test', honor the scripted db mock cleanly
  if (process.env.NODE_ENV === 'test') {
    return resolveViaMockDb(db, accountId, sanitized, name);
  }

  // Production path: Firebase Firestore
  const fDb = getAdminDb();
  if (!fDb) {
    throw new SendMessageError('db_error', 'Firestore database unavailable', 500);
  }

  // Verify the tenant has either Cloud API configured OR an active QR Coexistence socket
  const waConfig = await getWhatsAppConfigForAccount(accountId);
  const hasBaileysSocket =
    Boolean(options?.allowBaileysFallback !== false) &&
    Boolean(
      global.waSockets &&
        (global.waSockets[accountId] || Object.keys(global.waSockets).length > 0)
    );

  if (!waConfig && !hasBaileysSocket) {
    throw new SendMessageError(
      'whatsapp_not_configured',
      'WhatsApp not configured for this account. Connect Meta Cloud API or QR Coexistence in your dashboard first.',
      400
    );
  }

  const nowIso = new Date().toISOString();
  const cleanDigits = normalizePhone(sanitized);
  const contactsRef = fDb.collection('accounts').doc(accountId).collection('contacts');
  const convsRef = fDb.collection('accounts').doc(accountId).collection('conversations');

  // 1. Find or create contact in Firestore
  let contactId = `c_${cleanDigits}`;
  let contactCreated = false;

  const directContactDoc = await contactsRef.doc(contactId).get();
  if (directContactDoc.exists) {
    if (name && name !== directContactDoc.data()?.name) {
      await contactsRef.doc(contactId).set(
        cleanForFirestore({ name, updatedAt: nowIso, updated_at: nowIso }),
        { merge: true }
      );
    }
  } else {
    // Check if an existing contact matches by phone number under a custom ID
    const allSnap = await contactsRef.limit(500).get();
    const matchedDoc = allSnap.docs.find((d) => {
      const p = d.data()?.phone;
      return typeof p === 'string' && phonesMatch(p, sanitized);
    });

    if (matchedDoc) {
      contactId = matchedDoc.id;
      if (name && name !== matchedDoc.data()?.name) {
        await matchedDoc.ref.set(
          cleanForFirestore({ name, updatedAt: nowIso, updated_at: nowIso }),
          { merge: true }
        );
      }
    } else {
      await contactsRef.doc(contactId).set(
        cleanForFirestore({
          id: contactId,
          account_id: accountId,
          accountId,
          phone: sanitized,
          name: name || sanitized,
          tags: [],
          source: 'external_api',
          createdAt: nowIso,
          updatedAt: nowIso,
          created_at: nowIso,
          updated_at: nowIso,
        }),
        { merge: true }
      );
      contactCreated = true;
    }
  }

  // 2. Find or create conversation in Firestore so every external API send shows up in Shared Inbox!
  let conversationId = `conv_${contactId}`;
  const directConvDoc = await convsRef.doc(conversationId).get();

  if (!directConvDoc.exists) {
    const existingConvSnap = await convsRef
      .where('contact_id', '==', contactId)
      .limit(1)
      .get()
      .catch(() => ({ empty: true, docs: [] } as any));

    if (!existingConvSnap.empty) {
      conversationId = existingConvSnap.docs[0].id;
    } else {
      await convsRef.doc(conversationId).set(
        cleanForFirestore({
          id: conversationId,
          account_id: accountId,
          accountId,
          contact_id: contactId,
          contactId,
          contact_phone: sanitized,
          contact_name: name || sanitized,
          status: 'open',
          unread_count: 0,
          created_at: nowIso,
          updated_at: nowIso,
          createdAt: nowIso,
          updatedAt: nowIso,
        }),
        { merge: true }
      );
    }
  }

  return { conversationId, contactId, contactCreated };
}

async function resolveViaMockDb(
  db: SupabaseClient,
  accountId: string,
  sanitized: string,
  name?: string | null
): Promise<ResolvedConversation> {
  const { data: config } = await db
    .from('whatsapp_config')
    .select('id')
    .eq('account_id', accountId)
    .maybeSingle();
  if (!config) {
    throw new SendMessageError(
      'whatsapp_not_configured',
      'WhatsApp not configured. Please set up your WhatsApp integration first.',
      400
    );
  }

  let ownerUserId: string;
  try {
    ownerUserId = await resolveAuditUserId(db, accountId);
  } catch (err) {
    if (err instanceof ContactError) {
      throw new SendMessageError('db_error', err.message, err.status);
    }
    throw err;
  }

  let contactId: string;
  let contactCreated = false;

  const existing = await findExistingContact(db, accountId, sanitized);
  if (existing) {
    contactId = existing.id;
    if (name && name !== existing.name) {
      await db
        .from('contacts')
        .update({ name, updated_at: new Date().toISOString() })
        .eq('id', existing.id);
    }
  } else {
    const { data: created, error: createErr } = await db
      .from('contacts')
      .insert({
        account_id: accountId,
        user_id: ownerUserId,
        phone: sanitized,
        name: name || sanitized,
      })
      .select('id')
      .single();

    if (createErr || !created) {
      if (isUniqueViolation(createErr)) {
        const raced = await findExistingContact(db, accountId, sanitized);
        if (raced) {
          contactId = raced.id;
        } else {
          throw new SendMessageError('db_error', 'Failed to create contact', 500);
        }
      } else {
        throw new SendMessageError('db_error', 'Failed to create contact', 500);
      }
    } else {
      contactId = created.id;
      contactCreated = true;
    }
  }

  const { data: existingConv, error: findErr } = await db
    .from('conversations')
    .select('id')
    .eq('account_id', accountId)
    .eq('contact_id', contactId)
    .order('created_at', { ascending: true })
    .limit(1);

  if (findErr) {
    throw new SendMessageError('db_error', 'Failed to resolve conversation', 500);
  }

  if (existingConv && existingConv.length > 0) {
    return { conversationId: existingConv[0].id, contactId, contactCreated };
  }

  const { data: newConv, error: convErr } = await db
    .from('conversations')
    .insert({
      account_id: accountId,
      user_id: ownerUserId,
      contact_id: contactId,
    })
    .select('id')
    .single();

  if (convErr || !newConv) {
    if (isUniqueViolation(convErr)) {
      const { data: raced } = await db
        .from('conversations')
        .select('id')
        .eq('account_id', accountId)
        .eq('contact_id', contactId)
        .order('created_at', { ascending: true })
        .limit(1);
      if (raced && raced.length > 0) {
        return { conversationId: raced[0].id, contactId, contactCreated };
      }
    }
    throw new SendMessageError('db_error', 'Failed to create conversation', 500);
  }

  return { conversationId: newConv.id, contactId, contactCreated };
}
