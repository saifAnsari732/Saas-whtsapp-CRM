import { describe, it, expect, beforeEach, vi } from 'vitest';
import { 
  getChatbotConfig, 
  saveChatbotConfig, 
  getDefaultSettings,
  queueFollowUp,
  getFollowUpQueue,
  cancelFollowUpForContact,
  updateFollowUpItemStatus
} from './storage';
import { 
  matchesKeyword, 
  formatVariables, 
  processIncomingMessage 
} from './processor';
import { runPendingFollowUps } from './followup-runner';
import { ChatbotSettings, FollowUpQueueItem } from './types';

// Mock Firebase Admin to keep unit tests deterministic and offline-safe
vi.mock('@/lib/firebase/admin', () => ({
  getAdminDb: () => null,
}));
import '@/lib/firebase/admin';

// Mock Supabase admin
vi.mock('@/lib/ai/admin-client', () => ({
  supabaseAdmin: () => ({
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnThis(),
      insert: vi.fn().mockResolvedValue({ error: null }),
      update: vi.fn().mockReturnThis(),
      upsert: vi.fn().mockResolvedValue({ error: null }),
      eq: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ data: [] }),
      order: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    }),
  }),
}));

// Mock WhatsApp Meta API send
vi.mock('@/lib/whatsapp/meta-api', () => ({
  sendTextMessage: vi.fn().mockResolvedValue({ messageId: 'meta-msg-unit-123' }),
}));

// Mock WhatsApp get config
vi.mock('@/lib/whatsapp/get-config', () => ({
  getWhatsAppConfigForAccount: vi.fn().mockResolvedValue({
    phone_number_id: 'waba_phone_123',
    access_token: 'waba_token_abc',
  }),
}));

describe('AI Chatbot & Follow-ups Suite', () => {
  let accountId: string;
  const userId = 'usr_test_123';

  beforeEach(() => {
    // Unique account per test to prevent Firestore cross-run collisions
    accountId = `acc_test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    global.globalChatbotSettings = {};
    global.globalFollowUpQueue = {};
    global.globalBotReplyTurnHistory = {};
    global.waSockets = {};
  });

  describe('1. Dual-Channel Isolation (Coexistence vs Cloud API)', () => {
    it('returns channel-appropriate default settings', () => {
      const coexDefault = getDefaultSettings('coexistence');
      const cloudDefault = getDefaultSettings('cloud_api');

      expect(coexDefault.channel).toBe('coexistence');
      expect(coexDefault.typing_delay_seconds).toBe(2);

      expect(cloudDefault.channel).toBe('cloud_api');
      expect(cloudDefault.typing_delay_seconds).toBe(1);
    });

    it('saves and retrieves coexistence and cloud_api configs independently without cross-contamination', async () => {
      // Configure coexistence bot
      await saveChatbotConfig(accountId, userId, {
        is_active: true,
        welcome_message: 'Welcome from Personal Phone Coexistence!',
        typing_delay_seconds: 3,
      }, 'coexistence');

      // Configure cloud API bot with completely different settings
      await saveChatbotConfig(accountId, userId, {
        is_active: false,
        welcome_message: 'Welcome to Official Enterprise Cloud API!',
        typing_delay_seconds: 1,
      }, 'cloud_api');

      const coexConfig = await getChatbotConfig(accountId, userId, 'coexistence');
      const cloudConfig = await getChatbotConfig(accountId, userId, 'cloud_api');

      expect(coexConfig.is_active).toBe(true);
      expect(coexConfig.welcome_message).toBe('Welcome from Personal Phone Coexistence!');
      expect(coexConfig.typing_delay_seconds).toBe(3);

      expect(cloudConfig.is_active).toBe(false);
      expect(cloudConfig.welcome_message).toBe('Welcome to Official Enterprise Cloud API!');
      expect(cloudConfig.typing_delay_seconds).toBe(1);
    });
  });

  describe('2. Algorithmic Keyword Matching & Variable Formatting', () => {
    it('accurately matches exact keywords with punctuation resilience', () => {
      expect(matchesKeyword('Pricing', 'pricing', 'exact')).toBe(true);
      expect(matchesKeyword('Pricing!', 'pricing', 'exact')).toBe(true);
      expect(matchesKeyword('what is pricing?', 'pricing', 'exact')).toBe(false);
    });

    it('accurately matches substring and whole-word token matches for "contains"', () => {
      expect(matchesKeyword('hello can I get help', 'help', 'contains')).toBe(true);
      expect(matchesKeyword('need support now', 'support', 'contains')).toBe(true);
      expect(matchesKeyword('random words', 'support', 'contains')).toBe(false);
    });

    it('replaces all dynamic variables correctly', () => {
      const text = 'Hello {name}! Contact us at {phone}.';
      const formatted = formatVariables(text, { name: 'Rahul', phone: '919905234866' });
      expect(formatted).toBe('Hello Rahul! Contact us at 919905234866.');
    });
  });

  describe('3. Incoming Message Processing & Follow-up Scheduling', () => {
    it('matches keyword rule and queues follow-up step 1 with channel tag', { timeout: 15000 }, async () => {
      await saveChatbotConfig(accountId, userId, {
        is_active: true,
        bot_mode: 'keyword',
        keyword_rules: [
          {
            id: 'r1',
            keywords: ['pricing', 'rate', 'cost'],
            match_type: 'contains',
            reply_text: 'Our plans start at $19/mo, {name}!',
            is_active: true,
          }
        ],
        follow_up_sequence: {
          id: 'seq-1',
          name: 'Sales Followup',
          is_active: true,
          trigger_event: 'no_reply_inbound',
          cancel_on_reply: true,
          steps: [
            {
              id: 's1',
              step_number: 1,
              delay_value: 30,
              delay_unit: 'minutes',
              message_text: 'Hi {name}, following up on pricing!',
              is_active: true,
            }
          ]
        }
      }, 'coexistence');

      const result = await processIncomingMessage({
        accountId,
        userId,
        senderJid: '919905234866@s.whatsapp.net',
        messageText: 'Can you tell me the pricing?',
        senderName: 'Rahul',
        channel: 'coexistence',
      });

      expect(result.shouldReply).toBe(true);
      expect(result.source).toBe('keyword');
      expect(result.replyText).toContain('Our plans start at $19/mo, Rahul!');

      // Check that follow-up step 1 was queued
      const queue = await getFollowUpQueue(accountId, 'coexistence');
      expect(queue.length).toBe(1);
      expect(queue[0].contact_name).toBe('Rahul');
      expect(queue[0].channel).toBe('coexistence');
      expect(queue[0].status).toBe('pending');
      expect(queue[0].step_number).toBe(1);
    });

    it('incoming message cancels pending follow-ups for the contact', async () => {
      // First queue an item
      await queueFollowUp(accountId, {
        id: 'fq_pending_1',
        account_id: accountId,
        channel: 'cloud_api',
        contact_jid: '919905234866@s.whatsapp.net',
        contact_phone: '919905234866',
        contact_name: 'Rahul',
        step_number: 1,
        message_text: 'Checking in',
        scheduled_at: new Date(Date.now() + 10000).toISOString(),
        status: 'pending',
      });

      // Customer sends a message
      await processIncomingMessage({
        accountId,
        senderJid: '919905234866@s.whatsapp.net',
        messageText: 'I am replying now',
        senderName: 'Rahul',
        channel: 'cloud_api',
      });

      const queue = await getFollowUpQueue(accountId, 'cloud_api');
      const item = queue.find((q) => q.id === 'fq_pending_1');
      expect(item?.status).toBe('cancelled');
    });

    it('enforces anti-looping turn limit', async () => {
      await saveChatbotConfig(accountId, userId, {
        is_active: true,
        bot_mode: 'keyword',
        max_replies_per_conv: 2,
        keyword_rules: [
          {
            id: 'r1',
            keywords: ['ping'],
            match_type: 'contains',
            reply_text: 'pong',
            is_active: true,
          }
        ]
      }, 'coexistence');

      // 1st inbound
      const r1 = await processIncomingMessage({
        accountId,
        senderJid: '919905234866@s.whatsapp.net',
        messageText: 'ping',
        channel: 'coexistence',
      });
      expect(r1.shouldReply).toBe(true);

      // 2nd inbound
      const r2 = await processIncomingMessage({
        accountId,
        senderJid: '919905234866@s.whatsapp.net',
        messageText: 'ping',
        channel: 'coexistence',
      });
      expect(r2.shouldReply).toBe(true);

      // 3rd inbound (exceeds cap of 2)
      const r3 = await processIncomingMessage({
        accountId,
        senderJid: '919905234866@s.whatsapp.net',
        messageText: 'ping',
        channel: 'coexistence',
      });
      expect(r3.shouldReply).toBe(false);
    });
  });

  describe('4. Automated Follow-up Dispatch Runner', () => {
    it('dispatches due Cloud API follow-up via Meta API and advances to step 2', async () => {
      await saveChatbotConfig(accountId, userId, {
        is_active: true,
        follow_up_sequence: {
          id: 'seq-cloud-1',
          name: 'Cloud Lead Sequence',
          is_active: true,
          trigger_event: 'no_reply_inbound',
          cancel_on_reply: true,
          steps: [
            {
              id: 's1',
              step_number: 1,
              delay_value: 30,
              delay_unit: 'minutes',
              message_text: 'Step 1 message for {name}',
              is_active: true,
            },
            {
              id: 's2',
              step_number: 2,
              delay_value: 24,
              delay_unit: 'hours',
              message_text: 'Step 2 message for {name}',
              is_active: true,
            }
          ]
        }
      }, 'cloud_api');

      // Queue an item that was scheduled 5 minutes ago (due now)
      const pastTime = new Date(Date.now() - 5 * 60 * 1000).toISOString();
      await queueFollowUp(accountId, {
        id: 'fq_due_1',
        account_id: accountId,
        channel: 'cloud_api',
        contact_jid: '919905234866@s.whatsapp.net',
        contact_phone: '919905234866',
        contact_name: 'Alex',
        step_number: 1,
        message_text: 'Step 1 message for {name}',
        scheduled_at: pastTime,
        status: 'pending',
      });

      const result = await runPendingFollowUps({ accountId, channel: 'cloud_api' });
      expect(result.sent).toBe(1);

      // Verify that step 1 is now marked as 'sent'
      const queue = await getFollowUpQueue(accountId, 'cloud_api');
      const step1 = queue.find((q) => q.id === 'fq_due_1');
      expect(step1?.status).toBe('sent');

      // Verify that step 2 was scheduled
      const step2 = queue.find((q) => q.step_number === 2 && q.status === 'pending');
      expect(step2).toBeDefined();
      expect(step2?.message_text).toContain('Step 2 message for {name}');
    });

    it('dispatches due Coexistence follow-up via active Baileys socket', async () => {
      const mockSendMessage = vi.fn().mockResolvedValue({ key: { id: 'msg-wa-123' } });
      global.waSockets = {
        [accountId]: {
          user: { id: 'bot-phone@s.whatsapp.net' },
          sendMessage: mockSendMessage,
        } as any,
      };

      await saveChatbotConfig(accountId, userId, {
        is_active: true,
        follow_up_sequence: {
          id: 'seq-coex-1',
          name: 'Coex Lead Sequence',
          is_active: true,
          trigger_event: 'no_reply_inbound',
          cancel_on_reply: true,
          steps: [
            {
              id: 's1',
              step_number: 1,
              delay_value: 30,
              delay_unit: 'minutes',
              message_text: 'Coex Step 1 for {name}',
              is_active: true,
            }
          ]
        }
      }, 'coexistence');

      const pastTime = new Date(Date.now() - 60000).toISOString();
      await queueFollowUp(accountId, {
        id: 'fq_coex_due',
        account_id: accountId,
        channel: 'coexistence',
        contact_jid: '919876543210@s.whatsapp.net',
        contact_phone: '919876543210',
        contact_name: 'Priya',
        step_number: 1,
        message_text: 'Coex Step 1 for {name}',
        scheduled_at: pastTime,
        status: 'pending',
      });

      const result = await runPendingFollowUps({ accountId, channel: 'coexistence' });
      expect(result.sent).toBe(1);
      expect(mockSendMessage).toHaveBeenCalledWith(
        '919876543210@s.whatsapp.net',
        { text: 'Coex Step 1 for Priya' }
      );
    });
  });
});
