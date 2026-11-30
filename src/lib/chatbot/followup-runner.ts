import { 
  getChatbotConfig, 
  getFollowUpQueue, 
  queueFollowUp, 
  updateFollowUpItemStatus,
  normalizeContactKey 
} from './storage';
import { formatVariables } from './processor';
import { FollowUpQueueItem, ChatbotChannel } from './types';
import { getWhatsAppConfigForAccount } from '@/lib/whatsapp/get-config';
import { sendTextMessage } from '@/lib/whatsapp/meta-api';

export interface FollowUpRunResult {
  sent: number;
  checked: number;
  failed: number;
  errors?: string[];
}

/**
 * Executes pending follow-up messages across accounts that have reached their scheduled time.
 * Supports both Coexistence (Linked Phone Baileys Socket) and Cloud API (Meta Official WABA) channels.
 */
export async function runPendingFollowUps(options?: {
  accountId?: string;
  channel?: ChatbotChannel;
}): Promise<FollowUpRunResult> {
  let sentCount = 0;
  let checkedCount = 0;
  let failedCount = 0;
  const errors: string[] = [];

  const now = new Date();

  // 1. Gather accounts to check
  const accountsToCheck = new Set<string>();
  if (options?.accountId) {
    accountsToCheck.add(options.accountId);
  } else {
    // Include all active memory accounts
    if (global.globalFollowUpQueue) {
      Object.keys(global.globalFollowUpQueue).forEach((acc) => accountsToCheck.add(acc));
    }
    // Also discover accounts from Firestore
    try {
      const { getAdminDb } = await import('@/lib/firebase/admin');
      const fDb = getAdminDb();
      if (fDb) {
        const snap = await fDb.collection('accounts').limit(50).get().catch(() => null);
        snap?.forEach((doc) => accountsToCheck.add(doc.id));
      }
    } catch {}
  }

  for (const accountId of accountsToCheck) {
    let items: FollowUpQueueItem[] = [];
    try {
      items = await getFollowUpQueue(accountId, options?.channel);
    } catch {
      items = global.globalFollowUpQueue?.[accountId] || [];
    }

    if (!items || items.length === 0) continue;

    for (const item of items) {
      if (item.status !== 'pending') continue;

      const itemChannel: ChatbotChannel = item.channel || 'coexistence';
      if (options?.channel && itemChannel !== options.channel) continue;

      const scheduledDate = new Date(item.scheduled_at);
      if (scheduledDate > now) {
        // Not due yet
        continue;
      }

      checkedCount++;

      // Load channel-specific config
      const config = await getChatbotConfig(accountId, undefined, itemChannel);
      if (!config.is_active || !config.follow_up_sequence?.is_active) {
        continue;
      }

      // Mark as processing to prevent duplicate parallel dispatch
      await updateFollowUpItemStatus(accountId, item.id, 'processing');

      const contactPhone = normalizeContactKey(item.contact_jid || item.contact_phone || '');
      const formattedMessage = formatVariables(item.message_text, {
        name: item.contact_name,
        phone: contactPhone,
      });

      let dispatched = false;
      let dispatchError = '';

      try {
        if (itemChannel === 'coexistence') {
          // Channel 1: WhatsApp Coexistence Engine
          const sockets = global.waSockets || {};
          let socket = sockets[accountId] || null;

          // If not indexed by accountId, find first open socket matching account
          if (!socket) {
            for (const sock of Object.values(sockets)) {
              if (sock && (sock as any).user) {
                socket = sock;
                break;
              }
            }
          }

          if (socket) {
            const jid = item.contact_jid.includes('@') ? item.contact_jid : `${contactPhone}@s.whatsapp.net`;
            await socket.sendMessage(jid, { text: formattedMessage });
            dispatched = true;
          } else {
            dispatchError = 'Coexistence WhatsApp socket is offline or not paired';
          }
        } else {
          // Channel 2: Meta Official Cloud API Engine
          const waConfig = await getWhatsAppConfigForAccount(accountId);
          if (waConfig && waConfig.phone_number_id && waConfig.access_token) {
            const metaRes = await sendTextMessage({
              phoneNumberId: waConfig.phone_number_id,
              accessToken: waConfig.access_token,
              to: contactPhone,
              text: formattedMessage,
            });

            if (metaRes?.messageId) {
              dispatched = true;
            } else {
              dispatchError = 'Meta Cloud API returned no messageId';
            }
          } else {
            dispatchError = 'WhatsApp Cloud API is not configured or missing credentials';
          }
        }
      } catch (err: any) {
        dispatchError = err?.message || String(err);
      }

      if (dispatched) {
        sentCount++;
        await updateFollowUpItemStatus(accountId, item.id, 'sent', {
          sent_at: new Date().toISOString(),
        });

        // Check for subsequent step in sequence
        const nextStepNum = item.step_number + 1;
        const nextStep = config.follow_up_sequence.steps.find(
          (s) => s.step_number === nextStepNum && s.is_active
        );

        if (nextStep) {
          let nextDelayMs = nextStep.delay_value * 60 * 1000;
          if (nextStep.delay_unit === 'hours') nextDelayMs = nextStep.delay_value * 3600 * 1000;
          else if (nextStep.delay_unit === 'days') nextDelayMs = nextStep.delay_value * 86400 * 1000;

          const nextQueueItem: FollowUpQueueItem = {
            id: `fq-${Date.now()}-${Math.random().toString(36).substring(7)}`,
            account_id: accountId,
            channel: itemChannel,
            contact_jid: item.contact_jid,
            contact_phone: contactPhone,
            contact_name: item.contact_name,
            conversation_id: item.conversation_id,
            step_number: nextStepNum,
            message_text: nextStep.message_text,
            scheduled_at: new Date(Date.now() + nextDelayMs).toISOString(),
            status: 'pending',
            attempts: 0,
            created_at: new Date().toISOString(),
          };
          await queueFollowUp(accountId, nextQueueItem);
        }
      } else {
        failedCount++;
        const currentAttempts = (item.attempts || 0) + 1;
        errors.push(`[${itemChannel}] ${contactPhone}: ${dispatchError}`);

        if (currentAttempts >= 3) {
          await updateFollowUpItemStatus(accountId, item.id, 'failed', {
            attempts: currentAttempts,
            last_error: dispatchError,
          });
        } else {
          // Re-queue with slight retry delay
          const retryAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
          await updateFollowUpItemStatus(accountId, item.id, 'pending', {
            attempts: currentAttempts,
            scheduled_at: retryAt,
            last_error: dispatchError,
          });
        }
      }
    }
  }

  return {
    sent: sentCount,
    checked: checkedCount,
    failed: failedCount,
    errors: errors.slice(0, 10),
  };
}
