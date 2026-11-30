import { supabaseAdmin } from '@/lib/ai/admin-client';
import { 
  ChatbotSettings, 
  ChatbotChannel,
  PERSONA_PROMPTS,
  DEFAULT_KEYWORD_RULES,
  DEFAULT_FOLLOW_UP_STEPS,
  FollowUpQueueItem 
} from './types';

const DEFAULT_COEX_SETTINGS: ChatbotSettings = {
  channel: 'coexistence',
  is_active: false,
  bot_mode: 'hybrid',
  persona: 'sales',
  system_prompt: PERSONA_PROMPTS.sales.prompt,
  welcome_enabled: false,
  welcome_message: 'Hi {name}! 👋 Welcome to our WhatsApp service. How can we assist you today?',
  fallback_message: 'Thank you for reaching out! Our team has received your query and will reply shortly.',
  away_enabled: false,
  away_message: 'Thank you for your message! We are currently outside business hours and will connect as soon as possible.',
  typing_delay_seconds: 2,
  max_replies_per_conv: 6,
  keyword_rules: DEFAULT_KEYWORD_RULES,
  follow_up_sequence: {
    id: 'seq-coex-default',
    name: 'Coexistence Lead Follow-up',
    is_active: false,
    trigger_event: 'no_reply_inbound',
    cancel_on_reply: true,
    steps: DEFAULT_FOLLOW_UP_STEPS,
  },
};

const DEFAULT_CLOUD_SETTINGS: ChatbotSettings = {
  channel: 'cloud_api',
  is_active: false,
  bot_mode: 'hybrid',
  persona: 'sales',
  system_prompt: PERSONA_PROMPTS.sales.prompt,
  welcome_enabled: false,
  welcome_message: 'Hello {name}! 👋 Thank you for messaging our official WhatsApp Business account. How may we help you today?',
  fallback_message: 'Thanks for contacting us! A customer specialist will reply to your inquiry shortly.',
  away_enabled: false,
  away_message: 'Our official support team is currently offline. We will review your inquiry promptly during operating hours.',
  typing_delay_seconds: 1,
  max_replies_per_conv: 5,
  keyword_rules: DEFAULT_KEYWORD_RULES,
  follow_up_sequence: {
    id: 'seq-cloud-default',
    name: 'Meta Cloud API Lead Sequence',
    is_active: false,
    trigger_event: 'no_reply_inbound',
    cancel_on_reply: true,
    steps: DEFAULT_FOLLOW_UP_STEPS,
  },
};

export function getDefaultSettings(channel: ChatbotChannel = 'coexistence'): ChatbotSettings {
  return channel === 'cloud_api' ? { ...DEFAULT_CLOUD_SETTINGS } : { ...DEFAULT_COEX_SETTINGS };
}

// Global in-memory cache to ensure instant retrieval and fast response during socket/webhook events
declare global {
  var globalChatbotSettings: Record<string, ChatbotSettings> | undefined;
  var globalFollowUpQueue: Record<string, FollowUpQueueItem[]> | undefined;
}

function getSettingsCache(): Record<string, ChatbotSettings> {
  if (!global.globalChatbotSettings) {
    global.globalChatbotSettings = {};
  }
  return global.globalChatbotSettings;
}

export function getFollowUpQueueCache(): Record<string, FollowUpQueueItem[]> {
  if (!global.globalFollowUpQueue) {
    global.globalFollowUpQueue = {};
  }
  return global.globalFollowUpQueue;
}

/**
 * Builds standard cache/doc key with channel separation
 */
export function buildChatbotKey(accountId: string, userId?: string, channel: ChatbotChannel = 'coexistence'): string {
  const base = accountId || userId || 'default';
  return `${base}_${channel}`;
}

/**
 * Loads the chatbot configuration for a specific channel ('coexistence' | 'cloud_api')
 */
export async function getChatbotConfig(
  accountId: string, 
  userId?: string, 
  channel: ChatbotChannel = 'coexistence'
): Promise<ChatbotSettings> {
  const cacheKey = buildChatbotKey(accountId, userId, channel);
  const cache = getSettingsCache();
  if (cache[cacheKey]) {
    return cache[cacheKey];
  }

  const defaultSettings = getDefaultSettings(channel);

  // 1. Try Firebase Firestore with strict 1500ms timeout
  if (process.env.FIREBASE_ADMIN_PROJECT_ID && process.env.FIREBASE_ADMIN_CLIENT_EMAIL) {
    try {
      const { getAdminDb } = await import('@/lib/firebase/admin');
      const fDb = getAdminDb();
      if (fDb) {
        // First try channel-specific key: e.g. "acc123_coexistence"
        const docRef = fDb.collection('chatbot_settings').doc(cacheKey);
        const snap = await Promise.race([
          docRef.get(),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('firestore_timeout')), 1500))
        ]);

        if (snap && snap.exists) {
          const data = snap.data() as any;
          const merged: ChatbotSettings = {
            ...defaultSettings,
            ...data,
            channel,
          };
          cache[cacheKey] = merged;
          return merged;
        }

        // Backwards compatibility: if channel is 'coexistence', check old un-suffixed doc: "acc123"
        if (channel === 'coexistence') {
          const oldBaseKey = accountId || userId || 'default';
          const oldDocRef = fDb.collection('chatbot_settings').doc(oldBaseKey);
          const oldSnap = await oldDocRef.get().catch(() => null);
          if (oldSnap && oldSnap.exists) {
            const oldData = oldSnap.data() as any;
            const merged: ChatbotSettings = {
              ...defaultSettings,
              ...oldData,
              channel: 'coexistence',
            };
            cache[cacheKey] = merged;
            return merged;
          }
        }
      }
    } catch (fErr) {
      // Firestore lookup optional / timed out - fallback to Supabase or defaults
    }
  }

  // 2. Try Supabase baileys_settings for coexistence channel fallback
  if (channel === 'coexistence') {
    try {
      const db = supabaseAdmin();
      const { data: bSettings } = await db
        .from('baileys_settings')
        .select('auto_reply_enabled, auto_reply_text')
        .eq('account_id', accountId)
        .maybeSingle();

      if (bSettings && bSettings.auto_reply_text) {
        try {
          const parsed = JSON.parse(bSettings.auto_reply_text);
          if (parsed && typeof parsed === 'object' && parsed.bot_mode) {
            const merged: ChatbotSettings = {
              ...defaultSettings,
              ...parsed,
              channel: 'coexistence',
              is_active: bSettings.auto_reply_enabled ?? parsed.is_active ?? true,
            };
            cache[cacheKey] = merged;
            return merged;
          }
        } catch {
          // Plain text legacy string
          const merged: ChatbotSettings = {
            ...defaultSettings,
            channel: 'coexistence',
            is_active: bSettings.auto_reply_enabled,
            welcome_message: bSettings.auto_reply_text,
            fallback_message: bSettings.auto_reply_text,
          };
          cache[cacheKey] = merged;
          return merged;
        }
      }
    } catch (err) {
      console.warn('[chatbot/storage] Could not fetch settings from db, using defaults:', err);
    }
  }

  cache[cacheKey] = defaultSettings;
  return defaultSettings;
}

/**
 * Saves chatbot configuration to database and updates memory cache
 */
export async function saveChatbotConfig(
  accountId: string, 
  userId: string, 
  settings: Partial<ChatbotSettings>,
  channel: ChatbotChannel = 'coexistence'
): Promise<ChatbotSettings> {
  const current = await getChatbotConfig(accountId, userId, channel);
  const updated: ChatbotSettings = {
    ...current,
    ...settings,
    channel,
  };

  const cacheKey = buildChatbotKey(accountId, userId, channel);
  const cache = getSettingsCache();
  cache[cacheKey] = updated;

  // 1. Save to Firebase Firestore with timeout
  if (process.env.FIREBASE_ADMIN_PROJECT_ID && process.env.FIREBASE_ADMIN_CLIENT_EMAIL) {
    try {
      const { getAdminDb } = await import('@/lib/firebase/admin');
      const fDb = getAdminDb();
      if (fDb) {
        await Promise.race([
          fDb.collection('chatbot_settings').doc(cacheKey).set({
            ...updated,
            account_id: accountId,
            user_id: userId,
            channel,
            updated_at: new Date().toISOString(),
          }, { merge: true }),
          new Promise<void>((_, reject) => setTimeout(() => reject(new Error('firestore_save_timeout')), 2000))
        ]);
      }
    } catch (fErr) {
      console.warn('[chatbot/storage] Could not save to Firestore:', fErr);
    }
  }

  // 2. Also save to Supabase baileys_settings if channel is coexistence
  if (channel === 'coexistence') {
    try {
      const db = supabaseAdmin();
      const jsonString = JSON.stringify(updated);

      await db
        .from('baileys_settings')
        .upsert({
          account_id: accountId,
          user_id: userId,
          auto_reply_enabled: updated.is_active,
          auto_reply_text: jsonString,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'account_id' });
    } catch {
      // Supabase error tolerated
    }
  }

  return updated;
}

/**
 * Normalizes phone or JID string for clean matching
 */
export function normalizeContactKey(contactJidOrPhone: string): string {
  return contactJidOrPhone.replace(/@.*$/, '').replace(/[^0-9]/g, '');
}

/**
 * Follow-up Queue Management (Persistent Firestore + Fast Memory Cache)
 */
export async function getFollowUpQueue(
  accountId: string, 
  channel?: ChatbotChannel
): Promise<FollowUpQueueItem[]> {
  const memQueue = global.globalFollowUpQueue?.[accountId] || [];

  // Try fetching from Firestore accounts/{accountId}/chatbot_followups
  try {
    const { getAdminDb } = await import('@/lib/firebase/admin');
    const fDb = getAdminDb();
    if (fDb) {
      let query: any = fDb
        .collection('accounts')
        .doc(accountId)
        .collection('chatbot_followups')
        .orderBy('scheduled_at', 'asc')
        .limit(100);

      const snap = await Promise.race([
        query.get(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 1500))
      ]);

      if (snap && !snap.empty) {
        const firestoreItems: FollowUpQueueItem[] = [];
        snap.forEach((doc: any) => {
          firestoreItems.push({ id: doc.id, ...doc.data() });
        });

        // Update memory cache
        if (!global.globalFollowUpQueue) global.globalFollowUpQueue = {};
        global.globalFollowUpQueue[accountId] = firestoreItems;

        if (channel) {
          return firestoreItems.filter((item) => (item.channel || 'coexistence') === channel);
        }
        return firestoreItems;
      }
    }
  } catch {
    // Firestore error or timeout: return cached memory queue
  }

  if (channel) {
    return memQueue.filter((item) => (item.channel || 'coexistence') === channel);
  }
  return memQueue;
}

export async function queueFollowUp(accountId: string, item: FollowUpQueueItem): Promise<void> {
  const normPhone = normalizeContactKey(item.contact_jid || item.contact_phone || '');
  const enrichedItem: FollowUpQueueItem = {
    ...item,
    account_id: accountId,
    channel: item.channel || 'coexistence',
    contact_phone: normPhone,
    status: item.status || 'pending',
    attempts: item.attempts || 0,
    created_at: item.created_at || new Date().toISOString(),
  };

  // 1. Update in-memory queue
  if (!global.globalFollowUpQueue) global.globalFollowUpQueue = {};
  if (!global.globalFollowUpQueue[accountId]) {
    global.globalFollowUpQueue[accountId] = [];
  }

  // Remove existing pending items for same contact & channel to avoid duplicate steps
  global.globalFollowUpQueue[accountId] = global.globalFollowUpQueue[accountId].filter(
    (q) => {
      const qPhone = normalizeContactKey(q.contact_jid || q.contact_phone || '');
      const sameContact = qPhone === normPhone;
      const sameChannel = (q.channel || 'coexistence') === enrichedItem.channel;
      return !(sameContact && sameChannel && q.status === 'pending');
    }
  );
  global.globalFollowUpQueue[accountId].push(enrichedItem);

  // 2. Persist to Firestore
  try {
    const { getAdminDb } = await import('@/lib/firebase/admin');
    const fDb = getAdminDb();
    if (fDb) {
      await fDb
        .collection('accounts')
        .doc(accountId)
        .collection('chatbot_followups')
        .doc(enrichedItem.id)
        .set(enrichedItem, { merge: true });
    }
  } catch (err) {
    console.warn('[chatbot/storage] Could not persist follow-up to Firestore:', err);
  }
}

export async function cancelFollowUpForContact(
  accountId: string, 
  contactJidOrPhone: string,
  channel?: ChatbotChannel
): Promise<void> {
  const normTarget = normalizeContactKey(contactJidOrPhone);

  // 1. Update in-memory
  if (global.globalFollowUpQueue && global.globalFollowUpQueue[accountId]) {
    global.globalFollowUpQueue[accountId] = global.globalFollowUpQueue[accountId].map((item) => {
      const itemPhone = normalizeContactKey(item.contact_jid || item.contact_phone || '');
      const matchContact = itemPhone === normTarget;
      const matchChannel = !channel || (item.channel || 'coexistence') === channel;

      if (matchContact && matchChannel && item.status === 'pending') {
        return { ...item, status: 'cancelled' };
      }
      return item;
    });
  }

  // 2. Update Firestore
  try {
    const { getAdminDb } = await import('@/lib/firebase/admin');
    const fDb = getAdminDb();
    if (fDb) {
      const colRef = fDb.collection('accounts').doc(accountId).collection('chatbot_followups');
      const snap = await colRef
        .where('contact_phone', '==', normTarget)
        .where('status', '==', 'pending')
        .get();

      const batch = fDb.batch();
      let hasUpdates = false;
      snap.forEach((doc: any) => {
        const data = doc.data();
        if (!channel || (data.channel || 'coexistence') === channel) {
          batch.update(doc.ref, { 
            status: 'cancelled', 
            cancelled_at: new Date().toISOString(),
            cancelled_reason: 'customer_replied' 
          });
          hasUpdates = true;
        }
      });

      if (hasUpdates) {
        await batch.commit();
      }
    }
  } catch (err) {
    console.warn('[chatbot/storage] Could not cancel follow-up in Firestore:', err);
  }
}

export async function updateFollowUpItemStatus(
  accountId: string,
  itemId: string,
  status: FollowUpQueueItem['status'],
  extra?: Partial<FollowUpQueueItem>
): Promise<void> {
  // 1. Update in-memory
  if (global.globalFollowUpQueue && global.globalFollowUpQueue[accountId]) {
    global.globalFollowUpQueue[accountId] = global.globalFollowUpQueue[accountId].map((item) => {
      if (item.id === itemId) {
        return { ...item, status, ...extra };
      }
      return item;
    });
  }

  // 2. Update Firestore
  try {
    const { getAdminDb } = await import('@/lib/firebase/admin');
    const fDb = getAdminDb();
    if (fDb) {
      await fDb
        .collection('accounts')
        .doc(accountId)
        .collection('chatbot_followups')
        .doc(itemId)
        .set({ status, ...extra, updated_at: new Date().toISOString() }, { merge: true });
    }
  } catch (err) {
    console.warn('[chatbot/storage] Could not update follow-up status in Firestore:', err);
  }
}
