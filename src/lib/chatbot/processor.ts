import { getChatbotConfig, cancelFollowUpForContact, queueFollowUp, normalizeContactKey } from './storage';
import { ChatbotSettings, ChatbotChannel, FollowUpQueueItem } from './types';
import { supabaseAdmin } from '@/lib/ai/admin-client';
import { loadAiConfig } from '@/lib/ai/config';
import { generateReply } from '@/lib/ai/generate';
import { buildSystemPrompt } from '@/lib/ai/defaults';
import { retrieveKnowledge } from '@/lib/ai/knowledge';

export interface ProcessMessageInput {
  accountId: string;
  userId?: string;
  senderJid: string;
  messageText: string;
  senderName?: string;
  isFirstMessage?: boolean;
  channel?: ChatbotChannel;
  conversationId?: string;
}

export interface ProcessMessageResult {
  shouldReply: boolean;
  replyText: string | null;
  ruleMatched?: string;
  source?: 'broadcast' | 'keyword' | 'ai' | 'welcome' | 'away' | 'fallback';
  delayMs: number;
}

// In-memory loop protection: prevent bots from infinitely replying to bots
declare global {
  var globalBotReplyTurnHistory: Record<string, { count: number; windowStart: number }> | undefined;
}

function getTurnHistory(): Record<string, { count: number; windowStart: number }> {
  if (!global.globalBotReplyTurnHistory) {
    global.globalBotReplyTurnHistory = {};
  }
  return global.globalBotReplyTurnHistory;
}

/**
 * Format dynamic variables like {name}, {phone}, {time}, {date} in responses
 */
export function formatVariables(text: string, vars: { name?: string; phone?: string }): string {
  const name = vars.name || 'there';
  const phone = vars.phone || '';
  const now = new Date();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dateStr = now.toLocaleDateString([], { month: 'short', day: 'numeric' });

  return text
    .replace(/\{name\}/gi, name)
    .replace(/\{phone\}/gi, phone)
    .replace(/\{time\}/gi, timeStr)
    .replace(/\{date\}/gi, dateStr);
}

/**
 * High-performance keyword matcher supporting exact phrases, tokens, and punctuation-resilient matching
 */
export function matchesKeyword(text: string, keyword: string, matchType: 'exact' | 'contains'): boolean {
  const normText = text.toLowerCase().trim();
  const normKw = keyword.toLowerCase().trim();
  if (!normKw) return false;

  if (matchType === 'exact') {
    const cleanNoPunct = normText.replace(/[!?,.:;]+$/, '').trim();
    return normText === normKw || cleanNoPunct === normKw;
  }

  // matchType === 'contains'
  if (normText.includes(normKw)) {
    return true;
  }

  try {
    const escaped = normKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|\\s|[^a-zA-Z0-9])${escaped}($|\\s|[^a-zA-Z0-9])`, 'i');
    return regex.test(normText);
  } catch {
    return false;
  }
}

/**
 * Core engine for processing an incoming customer message and generating an automated reply
 * Fully isolated by channel: 'coexistence' vs 'cloud_api'
 */
export async function processIncomingMessage(input: ProcessMessageInput): Promise<ProcessMessageResult> {
  const { 
    accountId, 
    userId, 
    senderJid, 
    messageText, 
    senderName, 
    isFirstMessage,
    channel = 'coexistence',
    conversationId
  } = input;

  const cleanText = (messageText || '').trim();

  // 1. Any incoming message from this customer cancels their pending follow-up sequence
  try {
    await cancelFollowUpForContact(accountId, senderJid, channel);
  } catch (cancelErr) {
    console.warn('[chatbot/processor] Error cancelling pending follow-ups:', cancelErr);
  }

  if (!cleanText) {
    return { shouldReply: false, replyText: null, delayMs: 0 };
  }

  // 1.1 Priority Broadcast Auto-Reply Check:
  // If this sender recently received a broadcast campaign that has an auto-reply configured,
  // reply with that message immediately and once-only.
  try {
    const phone = normalizeContactKey(senderJid);
    const { data: contacts } = await supabaseAdmin()
      .from('contacts')
      .select('id, name')
      .eq('phone', phone)
      .limit(1);

    if (contacts && contacts.length > 0) {
      const contact = contacts[0];
      const { data: bRecipients } = await supabaseAdmin()
        .from('broadcast_recipients')
        .select('id, status, auto_reply_sent_at, broadcast_id, broadcasts!inner(id, name, account_id)')
        .eq('contact_id', contact.id)
        .in('status', ['sent', 'delivered', 'read', 'replied'])
        .order('created_at', { ascending: false })
        .limit(1);

      if (bRecipients && bRecipients.length > 0) {
        const row = bRecipients[0];
        const bcast: any = row.broadcasts;

        // Mark as replied in database if not yet
        if (row.status !== 'replied') {
          await supabaseAdmin()
            .from('broadcast_recipients')
            .update({ status: 'replied', replied_at: new Date().toISOString() })
            .eq('id', row.id)
            .catch(() => {});
        }

        // Check Firebase Firestore primary configuration
        let autoReplyEnabled = false;
        let autoReplyText = '';

        try {
          const { getAdminDb } = await import('@/lib/firebase/admin');
          const fDb = getAdminDb();
          if (fDb) {
            const docSnap = await fDb
              .collection('accounts')
              .doc(accountId)
              .collection('broadcast_auto_replies')
              .doc(bcast.id)
              .get();

            if (docSnap.exists) {
              const fbData = docSnap.data();
              const createdAt = fbData?.created_at ? new Date(fbData.created_at).getTime() : 0;
              const isRecent = createdAt > 0 && (Date.now() - createdAt) < 24 * 60 * 60 * 1000;
              autoReplyEnabled = Boolean(fbData?.auto_reply_enabled) && isRecent;
              autoReplyText = fbData?.auto_reply_text || '';
            }
          }
        } catch {}

        if (!autoReplyEnabled && (bcast as any)?.auto_reply_enabled) {
          autoReplyEnabled = true;
          autoReplyText = (bcast as any)?.auto_reply_text || '';
        }

        // Check if broadcast auto reply is enabled and not yet sent
        if (autoReplyEnabled && autoReplyText.trim()) {
          let alreadySentOnFirebase = false;
          try {
            const { getAdminDb } = await import('@/lib/firebase/admin');
            const fDb = getAdminDb();
            if (fDb) {
              const sentRef = fDb
                .collection('accounts')
                .doc(accountId)
                .collection('broadcast_auto_replies')
                .doc(bcast.id)
                .collection('sent_recipients')
                .doc(contact.id);
              const sentSnap = await sentRef.get();
              if (sentSnap.exists) {
                alreadySentOnFirebase = true;
              } else {
                await sentRef.set({ contact_id: contact.id, sent_at: new Date().toISOString() });
              }
            }
          } catch {}

          if (!alreadySentOnFirebase && !row.auto_reply_sent_at) {
            const nowIso = new Date().toISOString();
            try {
              await supabaseAdmin()
                .from('broadcast_recipients')
                .update({
                  status: 'replied',
                  replied_at: nowIso,
                  auto_reply_sent_at: nowIso,
                })
                .eq('id', row.id);
            } catch {}

            const formattedText = formatVariables(autoReplyText.trim(), {
              name: senderName || contact.name || 'there',
              phone,
            });

            return {
              shouldReply: true,
              replyText: formattedText,
              ruleMatched: `Broadcast "${bcast.name}" Auto-Reply`,
              source: 'broadcast',
              delayMs: 300,
            };
          }
        }
      }
    }
  } catch (bcastErr) {
    console.warn('[chatbot/processor] broadcast auto-reply check failed:', bcastErr);
  }

  // 2. Load Channel-Specific Chatbot configuration
  const config = await getChatbotConfig(accountId, userId, channel);
  if (!config.is_active) {
    return { shouldReply: false, replyText: null, delayMs: 0 };
  }

  // 2.1 Anti-Looping Protection: Check per-contact reply turns in current rolling 15m window
  const contactKey = `${accountId}_${channel}_${normalizeContactKey(senderJid)}`;
  const turnHistory = getTurnHistory();
  const nowMs = Date.now();
  const turnRecord = turnHistory[contactKey] || { count: 0, windowStart: nowMs };

  // Reset rolling window if older than 15 minutes
  if (nowMs - turnRecord.windowStart > 15 * 60 * 1000) {
    turnRecord.count = 0;
    turnRecord.windowStart = nowMs;
  }

  const maxAllowed = config.max_replies_per_conv || 6;
  if (turnRecord.count >= maxAllowed) {
    console.warn(`[chatbot/processor] Anti-looping cap reached for contact ${contactKey} (${turnRecord.count}/${maxAllowed} replies). Skipping.`);
    return { shouldReply: false, replyText: null, delayMs: 0 };
  }

  const delayMs = Math.max(
    300, 
    channel === 'cloud_api' ? 500 : (config.typing_delay_seconds || 2) * 1000
  );

  const vars = {
    name: senderName || normalizeContactKey(senderJid),
    phone: normalizeContactKey(senderJid),
  };

  // 3. Away / Out of Office check
  if (config.away_enabled && config.away_message) {
    turnRecord.count++;
    turnHistory[contactKey] = turnRecord;
    return {
      shouldReply: true,
      replyText: formatVariables(config.away_message, vars),
      source: 'away',
      delayMs,
    };
  }

  // 4. Keyword Match Check (runs if mode is 'keyword' or 'hybrid')
  if (config.bot_mode === 'keyword' || config.bot_mode === 'hybrid') {
    for (const rule of config.keyword_rules || []) {
      if (!rule.is_active) continue;

      const isMatched = (rule.keywords || []).some((kw) => {
        return matchesKeyword(cleanText, kw, rule.match_type || 'contains');
      });

      if (isMatched && rule.reply_text) {
        const formatted = formatVariables(rule.reply_text, vars);
        turnRecord.count++;
        turnHistory[contactKey] = turnRecord;

        // Schedule follow-up step 1 if configured
        void scheduleFirstFollowUp(config, accountId, senderJid, vars.name, channel, conversationId);

        return {
          shouldReply: true,
          replyText: formatted,
          ruleMatched: rule.keywords.join(', '),
          source: 'keyword',
          delayMs,
        };
      }
    }
  }

  // 5. If pure keyword mode and no keyword matched, check fallback
  if (config.bot_mode === 'keyword') {
    if (config.fallback_message) {
      turnRecord.count++;
      turnHistory[contactKey] = turnRecord;
      void scheduleFirstFollowUp(config, accountId, senderJid, vars.name, channel, conversationId);
      return {
        shouldReply: true,
        replyText: formatVariables(config.fallback_message, vars),
        source: 'fallback',
        delayMs,
      };
    }
    return { shouldReply: false, replyText: null, delayMs: 0 };
  }

  // 6. AI Smart Agent Mode (runs if mode is 'ai' or 'hybrid' fallback)
  try {
    const db = supabaseAdmin();
    const aiConfig = await loadAiConfig(db, accountId, { requireActive: false });

    if (aiConfig && aiConfig.apiKey) {
      const messages = [
        { role: 'user' as const, content: cleanText }
      ];

      const knowledge = await retrieveKnowledge(db, accountId, aiConfig, cleanText).catch(() => []);
      const systemPrompt = buildSystemPrompt({
        userPrompt: config.system_prompt || aiConfig.systemPrompt,
        mode: 'auto_reply',
        knowledge,
      });

      const { text } = await generateReply({
        config: aiConfig,
        systemPrompt,
        messages,
      });

      if (text && text.trim()) {
        turnRecord.count++;
        turnHistory[contactKey] = turnRecord;
        void scheduleFirstFollowUp(config, accountId, senderJid, vars.name, channel, conversationId);

        return {
          shouldReply: true,
          replyText: text.trim(),
          source: 'ai',
          delayMs,
        };
      }
    }
  } catch (err: any) {
    console.warn('[chatbot/processor] AI generation failed or not configured, using fallback:', err?.message || err);
  }

  // 7. Fallback or Welcome message if AI could not generate
  if (isFirstMessage && config.welcome_enabled && config.welcome_message) {
    turnRecord.count++;
    turnHistory[contactKey] = turnRecord;
    void scheduleFirstFollowUp(config, accountId, senderJid, vars.name, channel, conversationId);
    return {
      shouldReply: true,
      replyText: formatVariables(config.welcome_message, vars),
      source: 'welcome',
      delayMs,
    };
  }

  if (config.fallback_message) {
    turnRecord.count++;
    turnHistory[contactKey] = turnRecord;
    void scheduleFirstFollowUp(config, accountId, senderJid, vars.name, channel, conversationId);
    return {
      shouldReply: true,
      replyText: formatVariables(config.fallback_message, vars),
      source: 'fallback',
      delayMs,
    };
  }

  return { shouldReply: false, replyText: null, delayMs: 0 };
}

/**
 * Helper to queue the first follow-up step for a contact after sending an automated reply
 */
async function scheduleFirstFollowUp(
  config: ChatbotSettings, 
  accountId: string, 
  contactJid: string, 
  contactName: string,
  channel: ChatbotChannel,
  conversationId?: string
) {
  const seq = config.follow_up_sequence;
  if (!seq || !seq.is_active || !seq.steps || seq.steps.length === 0) return;

  const firstStep = seq.steps.find((s) => s.step_number === 1 && s.is_active);
  if (!firstStep) return;

  let delayMs = firstStep.delay_value * 60 * 1000; // default minutes
  if (firstStep.delay_unit === 'hours') {
    delayMs = firstStep.delay_value * 3600 * 1000;
  } else if (firstStep.delay_unit === 'days') {
    delayMs = firstStep.delay_value * 86400 * 1000;
  }

  const scheduledTime = new Date(Date.now() + delayMs).toISOString();

  const queueItem: FollowUpQueueItem = {
    id: `fq-${Date.now()}-${Math.random().toString(36).substring(7)}`,
    account_id: accountId,
    channel,
    contact_jid: contactJid,
    contact_phone: normalizeContactKey(contactJid),
    contact_name: contactName,
    conversation_id: conversationId,
    step_number: 1,
    message_text: firstStep.message_text,
    scheduled_at: scheduledTime,
    status: 'pending',
    attempts: 0,
    created_at: new Date().toISOString(),
    last_incoming_at: new Date().toISOString(),
  };

  await queueFollowUp(accountId, queueItem);
}
