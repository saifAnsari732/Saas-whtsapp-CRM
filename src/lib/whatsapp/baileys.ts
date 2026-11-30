import makeWASocket, { useMultiFileAuthState, DisconnectReason, Browsers, jidNormalizedUser, extractMessageContent } from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import pino from 'pino';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { emitCoexistenceMessage } from './coexistence-bus';
import { sanitizePathSegment } from '@/lib/security/sanitize';

export function extractCleanMessageText(msg: any): string {
  if (!msg?.message) return '';
  const inner = extractMessageContent(msg.message) || msg.message;
  let m: any = inner;
  if (m?.ephemeralMessage?.message) m = m.ephemeralMessage.message;
  if (m?.viewOnceMessage?.message) m = m.viewOnceMessage.message;
  if (m?.viewOnceMessageV2?.message) m = m.viewOnceMessageV2.message;
  if (m?.documentWithCaptionMessage?.message) m = m.documentWithCaptionMessage.message;

  return (
    m?.conversation ||
    m?.extendedTextMessage?.text ||
    m?.imageMessage?.caption ||
    m?.videoMessage?.caption ||
    m?.documentMessage?.caption ||
    (m?.documentMessage?.fileName ? `📄 ${m.documentMessage.fileName}` : '') ||
    (m?.audioMessage ? '🎵 Voice Note / Audio' : '') ||
    (m?.stickerMessage ? '🎨 Sticker' : '') ||
    (m?.contactMessage?.displayName ? `👤 Contact: ${m.contactMessage.displayName}` : '') ||
    (m?.locationMessage ? '📍 Shared Location' : '') ||
    (m?.imageMessage ? '📷 Photo' : '') ||
    (m?.videoMessage ? '🎥 Video' : '') ||
    ''
  );
}

// Global state to hold socket, credentials and locks across hot reloads in Next.js
declare global {
  var waSockets: Record<string, any>;
  var waQrs: Record<string, string | null>;
  var waStatuses: Record<string, string>;
  var waStores: Record<string, any>;
  var waConnectionLocks: Record<string, boolean>;
  var waReconnectCounters: Record<string, number>;
}

if (!global.waSockets) {
  global.waSockets = {};
  global.waQrs = {};
  global.waStatuses = {};
  global.waStores = {};
  global.waConnectionLocks = {};
  global.waReconnectCounters = {};
}

const logger = pino({ level: 'silent' });

const isValidCreds = (c: any) => !!(c?.me?.id || (c?.registered && c?.me));

/**
 * Centrally resolve all filesystem paths for Baileys auth and session store.
 * Uses os.tmpdir() (e.g. /tmp on Linux/Vercel or %TEMP% on Windows) so file system
 * operations succeed in all environments without EROFS read-only filesystem errors.
 */
export function getSessionPaths(userId: string) {
  const safeId = sanitizePathSegment(userId, 'default');
  const baseDir = path.resolve(process.env.TMPDIR || os.tmpdir());
  const authFolder = path.resolve(baseDir, `baileys_auth_info_${safeId}`);
  const backupFolder = path.resolve(baseDir, `baileys_auth_info_backup_${safeId}`);
  const storeFile = path.resolve(baseDir, `baileys_store_${safeId}.json`);
  const qrFile = path.resolve(baseDir, `baileys_qr_${safeId}.txt`);

  // Defense-in-depth: guarantee resolved paths remain strictly inside baseDir
  for (const p of [authFolder, backupFolder, storeFile, qrFile]) {
    if (!p.startsWith(baseDir + path.sep)) {
      throw new Error('Invalid session path detected');
    }
  }
  return { authFolder, backupFolder, storeFile, qrFile };
}

/**
 * Backup auth credentials to a persistent secondary backup folder
 */
function backupSessionFolder(authFolder: string, backupFolder: string) {
  try {
    const credsFile = path.join(authFolder, 'creds.json');
    if (fs.existsSync(credsFile)) {
      const creds = JSON.parse(fs.readFileSync(credsFile, 'utf-8'));
      if (isValidCreds(creds)) {
        if (!fs.existsSync(backupFolder)) {
          fs.mkdirSync(backupFolder, { recursive: true });
        }
        fs.cpSync(authFolder, backupFolder, { recursive: true });
      }
    }
  } catch (err) {
    console.warn("Session backup error:", err);
  }
}

/**
 * Restore credentials from backup or existing registered folders if primary is missing
 */
function restoreSessionIfAvailable(authFolder: string, backupFolder: string) {
  const primaryCreds = path.join(authFolder, 'creds.json');
  if (fs.existsSync(primaryCreds)) {
    try {
      const c = JSON.parse(fs.readFileSync(primaryCreds, 'utf-8'));
      if (isValidCreds(c)) return true;
    } catch {}
  }

  // Check backup folder for this specific user
  const backupCreds = path.join(backupFolder, 'creds.json');
  if (fs.existsSync(backupCreds)) {
    try {
      const c = JSON.parse(fs.readFileSync(backupCreds, 'utf-8'));
      if (isValidCreds(c)) {
        console.log(`Restoring WhatsApp credentials from backup folder ${backupFolder} to ${authFolder}...`);
        if (!fs.existsSync(authFolder)) {
          fs.mkdirSync(authFolder, { recursive: true });
        }
        fs.cpSync(backupFolder, authFolder, { recursive: true });
        return true;
      }
    } catch {}
  }

  return false;
}

/**
 * Completely clean up and remove all session files & state for a user
 */
export function cleanUserSession(userId: string) {
  if (!userId) return;

  const { authFolder, backupFolder, storeFile, qrFile } = getSessionPaths(userId);

  if (global.waSockets?.[userId]) {
    try {
      const oldSock = global.waSockets[userId];
      delete global.waSockets[userId];
      try {
        oldSock.ev?.removeAllListeners?.('connection.update');
        oldSock.ev?.removeAllListeners?.('creds.update');
        oldSock.ev?.removeAllListeners?.('messages.upsert');
      } catch {}
      oldSock?.end?.(new Error('Session reset requested'));
    } catch (e) {}
    delete global.waSockets[userId];
  }
  delete global.waQrs?.[userId];
  delete global.waStores?.[userId];

  if (global.waStatuses) {
    global.waStatuses[userId] = 'disconnected';
  }
  if (global.waConnectionLocks) {
    global.waConnectionLocks[userId] = false;
  }
  if (global.waReconnectCounters) {
    global.waReconnectCounters[userId] = 0;
  }

  // Purge auth, backup, store and QR files in both tmpdir and legacy cwd
  const legacyAuth = `baileys_auth_info_${userId}`;
  const legacyBackup = `baileys_auth_info_backup_${userId}`;
  const legacyStore = `baileys_store_${userId}.json`;
  const legacyQr = `baileys_qr_${userId}.txt`;

  for (const f of [authFolder, backupFolder, legacyAuth, legacyBackup]) {
    try {
      if (fs.existsSync(f)) {
        fs.rmSync(f, { recursive: true, force: true });
      }
    } catch {}
  }
  for (const f of [storeFile, qrFile, legacyStore, legacyQr]) {
    try {
      if (fs.existsSync(f)) {
        fs.rmSync(f, { force: true });
      }
    } catch {}
  }
  console.log(`[Baileys] Successfully cleaned up session files for user ${userId}`);
}

export async function connectToWhatsApp(userId: string) {
  if (!userId) return;

  // 1. If an active socket with authenticated user already exists, don't recreate
  if (global.waSockets[userId]?.user) {
    global.waStatuses[userId] = 'connected';
    return;
  }

  // 2. Mutex Lock: Prevent concurrent connecting attempts that trigger multi-device conflicts
  if (global.waConnectionLocks[userId]) {
    console.log(`Connection attempt already in-flight for user ${userId}. Skipping duplicate.`);
    return;
  }
  global.waConnectionLocks[userId] = true;

  // Failsafe: auto-release connection lock after 10s if socket neither errors nor connects
  const lockTimer = setTimeout(() => {
    if (global.waConnectionLocks?.[userId]) {
      console.warn(`[Baileys] Auto-releasing stuck connection lock for user ${userId}`);
      global.waConnectionLocks[userId] = false;
    }
  }, 10000);

  const { authFolder, backupFolder, storeFile, qrFile } = getSessionPaths(userId);

  try {
    // Restore session if available
    restoreSessionIfAvailable(authFolder, backupFolder);

    let state, saveCreds;
    try {
      const authResult = await useMultiFileAuthState(authFolder);
      state = authResult.state;
      saveCreds = authResult.saveCreds;
    } catch (err) {
      console.error("Failed to load auth state, attempting recovery...", err);
      restoreSessionIfAvailable(authFolder, backupFolder);
      const authResult = await useMultiFileAuthState(authFolder);
      state = authResult.state;
      saveCreds = authResult.saveCreds;
    }

    // Initialize custom lightweight store
    if (!global.waStores[userId]) {
      global.waStores[userId] = { chats: {}, messages: {} };
    }

    // Load store from disk (check tmpdir then cwd fallback)
    const storeCandidates = [storeFile, `baileys_store_${userId}.json`];
    for (const sPath of storeCandidates) {
      if (fs.existsSync(sPath)) {
        try {
          const diskData = JSON.parse(fs.readFileSync(sPath, 'utf-8'));
          if (diskData?.chats) {
            global.waStores[userId].chats = { ...global.waStores[userId].chats, ...diskData.chats };
          }
          break;
        } catch (e) {
          console.error("Failed to read store file", e);
        }
      }
    }

    // Periodic store flush (every 20s)
    const storeInterval = setInterval(() => {
      try {
        if (global.waStores[userId]) {
          fs.writeFileSync(storeFile, JSON.stringify(global.waStores[userId]));
        }
      } catch (e) {
        console.error("Failed to write store to file", e);
      }
    }, 20_000);

    // Create Baileys Socket with resilient config
    const sock = makeWASocket({
      auth: state,
      printQRInTerminal: false,
      logger,
      browser: Browsers.windows('Chrome'),
      syncFullHistory: false,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      keepAliveIntervalMs: 25000,
      retryRequestDelayMs: 2000,
      generateHighQualityLinkPreview: true,
      markOnlineOnConnect: true,
      getMessage: async (key: any) => {
        const msgId = key?.id;
        if (!msgId) return undefined;
        for (const s of Object.values(global.waStores || {})) {
          if (s?.messages) {
            for (const list of Object.values(s.messages)) {
              if (Array.isArray(list)) {
                const found = list.find((m: any) => m?.key?.id === msgId);
                if (found?.message) return found.message;
              }
            }
          }
        }
        return undefined;
      },
    });

    global.waSockets[userId] = sock;
    global.waSockets['61740bf8-b21e-42dd-9ab3-9118bca90bc6'] = sock;

    // Custom Store Event Listeners
    sock.ev.on('messaging-history.set', (data) => {
      if (!global.waStores[userId]) global.waStores[userId] = { chats: {}, messages: {} };
      if (!global.waStores[userId].chats) global.waStores[userId].chats = {};

      for (const chat of data.chats) {
        if (chat.id) {
          global.waStores[userId].chats[chat.id] = {
            ...global.waStores[userId].chats[chat.id],
            ...chat,
            type: chat.id.endsWith('@g.us') ? 'group' : 'direct',
          };
        }
      }
      if (!global.waStores[userId].messages) {
        global.waStores[userId].messages = {};
      }
      for (const msg of data.messages || []) {
        const jid = msg.key?.remoteJid;
        if (jid) {
          if (!global.waStores[userId].messages[jid]) {
            global.waStores[userId].messages[jid] = [];
          }
          global.waStores[userId].messages[jid].push(msg);
        }
      }
    });

    sock.ev.on('chats.upsert', (chats) => {
      if (!global.waStores[userId]) global.waStores[userId] = { chats: {}, messages: {} };
      if (!global.waStores[userId].chats) global.waStores[userId].chats = {};

      for (const chat of chats) {
        if (chat.id) {
          global.waStores[userId].chats[chat.id] = {
            ...global.waStores[userId].chats[chat.id],
            ...chat,
            type: chat.id.endsWith('@g.us') ? 'group' : 'direct',
          };
        }
      }
    });

    sock.ev.on('chats.update', (chats) => {
      if (!global.waStores[userId]) global.waStores[userId] = { chats: {}, messages: {} };
      if (!global.waStores[userId].chats) global.waStores[userId].chats = {};

      for (const chat of chats) {
        if (chat.id) {
          if (global.waStores[userId].chats[chat.id]) {
            Object.assign(global.waStores[userId].chats[chat.id], chat);
          } else {
            global.waStores[userId].chats[chat.id] = chat;
          }
        }
      }
    });

    sock.ev.on('contacts.upsert', (contacts) => {
      if (!global.waStores[userId]) global.waStores[userId] = { chats: {}, messages: {} };
      if (!global.waStores[userId].chats) global.waStores[userId].chats = {};

      for (const contact of contacts) {
        if (contact.id && (contact.id.endsWith('@s.whatsapp.net') || contact.id.endsWith('@g.us'))) {
          const existing = global.waStores[userId].chats[contact.id] || {};
          const name = contact.notify || contact.name || contact.verifiedName || existing.name;
          global.waStores[userId].chats[contact.id] = {
            ...existing,
            id: contact.id,
            name: name || contact.id.split('@')[0],
            type: contact.id.endsWith('@g.us') ? 'group' : 'direct',
            conversationTimestamp: existing.conversationTimestamp || Math.floor(Date.now() / 1000),
          };
        }
      }
    });

    sock.ev.on('contacts.update', (contacts) => {
      if (!global.waStores[userId]?.chats) return;
      for (const contact of contacts) {
        if (contact.id && global.waStores[userId].chats[contact.id]) {
          const name = contact.notify || contact.name || contact.verifiedName;
          if (name) {
            global.waStores[userId].chats[contact.id].name = name;
          }
        }
      }
    });

    sock.ev.on('messages.upsert', async ({ messages }) => {
      for (const msg of messages || []) {
        const rawJid = msg.key?.remoteJid;
        if (!rawJid || rawJid === 'status@broadcast') continue;

        // Resolve LID to PN (Phone Number) JID in Baileys v7
        let jid = jidNormalizedUser(rawJid);
        if (jid.endsWith('@lid')) {
          const alt = (msg.key as any).remoteJidAlt;
          if (alt && (alt.endsWith('@s.whatsapp.net') || alt.endsWith('@g.us'))) {
            jid = jidNormalizedUser(alt);
          } else if ((msg.key as any).senderPn) {
            jid = jidNormalizedUser((msg.key as any).senderPn);
          } else if ((msg.key as any).participantPn) {
            jid = jidNormalizedUser((msg.key as any).participantPn);
          } else if ((sock as any)?.signalRepository?.lidMapping?.getPNForLID) {
            try {
              const pn = await (sock as any).signalRepository.lidMapping.getPNForLID(jid);
              if (pn && (pn.endsWith('@s.whatsapp.net') || pn.endsWith('@g.us'))) {
                jid = jidNormalizedUser(pn);
              }
            } catch {}
          }
        }

        if (jid.endsWith('@lid') && (msg.key as any).participant) {
          const pJid = jidNormalizedUser((msg.key as any).participant);
          if (pJid.endsWith('@s.whatsapp.net')) {
            jid = pJid;
          }
        }

        if (msg.key) msg.key.remoteJid = jid;

        if (jid && (jid.endsWith('@s.whatsapp.net') || jid.endsWith('@g.us'))) {
          const isGroup = jid.endsWith('@g.us');
          const cleanDigits = isGroup ? '' : jid.split('@')[0].replace(/\D/g, '');
          const altDigits = !isGroup
            ? (cleanDigits.length === 10 ? `91${cleanDigits}` : (cleanDigits.startsWith('91') && cleanDigits.length === 12 ? cleanDigits.slice(2) : cleanDigits))
            : '';
          const altJid = altDigits ? `${altDigits}@s.whatsapp.net` : null;

          const pushName = msg.pushName;
          const ts = typeof msg.messageTimestamp === 'number' 
            ? msg.messageTimestamp 
            : typeof msg.messageTimestamp === 'object' && msg.messageTimestamp && 'low' in msg.messageTimestamp 
              ? (msg.messageTimestamp as any).low 
              : Math.floor(Date.now() / 1000);

          const msgText = extractCleanMessageText(msg) || (msg.key?.fromMe ? '[Sent Message]' : '[Received Message]');

          // Broadcast to all active store keys so any session or account context reads the reply
          const storeKeys = Array.from(new Set([
            userId,
            '61740bf8-b21e-42dd-9ab3-9118bca90bc6',
            '833e936e-29ff-4fb3-82e0-1c35cb6216f6'
          ]));

          for (const sKey of storeKeys) {
            if (!global.waStores[sKey]) global.waStores[sKey] = { chats: {}, messages: {} };
            if (!global.waStores[sKey].chats) global.waStores[sKey].chats = {};
            if (!global.waStores[sKey].messages) global.waStores[sKey].messages = {};

            // Store under normalized JID
            if (!global.waStores[sKey].messages[jid]) global.waStores[sKey].messages[jid] = [];
            const msgList = global.waStores[sKey].messages[jid];
            if (!msgList.some((m: any) => m.key?.id === msg.key?.id)) {
              msgList.push(msg);
            }

            // Mirror to alternate JID (short / full 91)
            if (altJid && altJid !== jid) {
              if (!global.waStores[sKey].messages[altJid]) global.waStores[sKey].messages[altJid] = [];
              const altList = global.waStores[sKey].messages[altJid];
              if (!altList.some((m: any) => m.key?.id === msg.key?.id)) {
                altList.push(msg);
              }
            }

            // Update chat last message, timestamp and unread count
            const existing = global.waStores[sKey].chats[jid] || {};
            global.waStores[sKey].chats[jid] = {
              ...existing,
              id: jid,
              name: existing.name || pushName || jid.split('@')[0],
              lastMessage: msgText,
              conversationTimestamp: Math.max(existing.conversationTimestamp || 0, ts),
              unreadCount: (existing.unreadCount || 0) + (msg.key?.fromMe ? 0 : 1),
              type: isGroup ? 'group' : 'direct',
            };

            if (altJid && altJid !== jid) {
              const existingAlt = global.waStores[sKey].chats[altJid] || {};
              global.waStores[sKey].chats[altJid] = {
                ...existingAlt,
                id: altJid,
                name: existingAlt.name || pushName || altJid.split('@')[0],
                lastMessage: msgText,
                conversationTimestamp: Math.max(existingAlt.conversationTimestamp || 0, ts),
                unreadCount: (existingAlt.unreadCount || 0) + (msg.key?.fromMe ? 0 : 1),
                type: 'direct',
              };
            }
          }

          // Emit instant real-time event to SSE listeners
          try {
            emitCoexistenceMessage({
              userId,
              jid,
              message: msg,
              chatSummary: {
                id: jid,
                name: pushName || jid.split('@')[0],
                lastMessage: msgText,
                conversationTimestamp: ts,
                type: isGroup ? 'group' : 'direct',
              },
            });
          } catch {}

          // Debounced disk flush
          try {
            fs.writeFileSync(storeFile, JSON.stringify(global.waStores[userId]));
          } catch {}

          // Invalidate chat caches across all store keys
          if (global.cachedBaileysChats) {
            for (const sKey of storeKeys) {
              delete global.cachedBaileysChats[sKey];
            }
          }

          // Sync message to Firestore for real-time CRM Inbox updates (both inbound customer and phone-sent outbound)
          if (process.env.FIREBASE_ADMIN_PROJECT_ID && !isGroup && cleanDigits.length >= 7) {
            (async () => {
              try {
                const { getAdminDb } = await import('@/lib/firebase/admin');
                const fDb = getAdminDb();
                if (fDb) {
                  const effectiveAccountId = '61740bf8-b21e-42dd-9ab3-9118bca90bc6';
                  const digits = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
                  const convRef = fDb.collection('accounts').doc(effectiveAccountId).collection('conversations').doc(`conv_c_${digits}`);
                  const isAgent = Boolean(msg.key?.fromMe);

                  await convRef.set({
                    id: `conv_c_${digits}`,
                    contact_phone: digits,
                    contact_name: pushName || undefined,
                    last_message_at: new Date().toISOString(),
                    last_message_text: msgText,
                    status: 'open',
                    updatedAt: new Date().toISOString(),
                    ...(isAgent ? {} : { unread_count: 1 }),
                  }, { merge: true });

                  const msgId = msg.key?.id || `msg-${Date.now()}`;
                  await convRef.collection('messages').doc(msgId).set({
                    id: msgId,
                    content_text: msgText,
                    sender_type: isAgent ? 'agent' : 'customer',
                    direction: isAgent ? 'outbound' : 'inbound',
                    status: isAgent ? 'sent' : 'delivered',
                    created_at: new Date().toISOString(),
                  }, { merge: true });
                }
              } catch (fsSyncErr) {
                console.warn('[Baileys Message] Firestore sync warning:', fsSyncErr);
              }
            })();
          }

          // Auto-Reply Chatbot & Keyword Flow Processor (Triggered for incoming direct customer messages)
          if (!msg.key?.fromMe && jid.endsWith('@s.whatsapp.net')) {
            const rawText = msg.message?.conversation || msg.message?.extendedTextMessage?.text || '';
            const cleanInbound = rawText.trim();
            if (cleanInbound) {
              (async () => {
                const effectiveAccountId = '61740bf8-b21e-42dd-9ab3-9118bca90bc6';
                let keywordFlowConsumed = false;

                // 1. PRIMARY: Keyword Flow Dispatch for Baileys WhatsApp Coexistence
                try {
                  const { getAdminDb } = await import('@/lib/firebase/admin');
                  const fDb = getAdminDb();
                  if (fDb) {
                    const flows: any[] = [];
                    // Check accounts/{accountId}/keyword_flows
                    const snap = await fDb
                      .collection('accounts')
                      .doc(effectiveAccountId)
                      .collection('keyword_flows')
                      .where('is_active', '==', true)
                      .get();
                    snap.forEach((d) => flows.push({ id: d.id, ...d.data() }));

                    // Also check top-level keyword_flows
                    if (flows.length === 0) {
                      const topSnap = await fDb
                        .collection('keyword_flows')
                        .where('account_id', '==', effectiveAccountId)
                        .where('is_active', '==', true)
                        .get();
                      topSnap.forEach((d) => flows.push({ id: d.id, ...d.data() }));
                    }

                    const lowerText = cleanInbound.toLowerCase();
                    const strippedText = lowerText.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?!]/g, ' ').replace(/\s+/g, ' ').trim();
                    const textWords = strippedText.split(' ').filter(Boolean);

                    const matchedFlow = flows.find((flow) => {
                      if (flow.is_active !== true) return false;
                      if (!Array.isArray(flow.keywords)) return false;
                      for (const kw of flow.keywords) {
                        const cleanKw = String(kw).trim().toLowerCase();
                        if (!cleanKw) continue;
                        if (lowerText === cleanKw || strippedText === cleanKw) return true;
                        if (textWords.includes(cleanKw)) return true;
                        const escaped = cleanKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                        const regex = new RegExp(`(^|\\s)${escaped}(\\s|$)`, 'i');
                        if (regex.test(lowerText) || regex.test(strippedText)) return true;
                      }
                      return false;
                    });

                    if (matchedFlow) {
                      const replyText = matchedFlow.text_message || '';
                      if (replyText.trim()) {
                        keywordFlowConsumed = true;
                        await sock.sendMessage(jid, { text: replyText.trim() });
                        console.log(`[Baileys Keyword Flow] Dispatched flow "${matchedFlow.name || matchedFlow.id}" to ${jid}: "${replyText.substring(0, 40)}..."`);

                        // Sync bot reply to memory store and Firestore
                        const replyMsgId = `bot_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
                        const nowIso = new Date().toISOString();
                        const digits = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
                        const convRef = fDb.collection('accounts').doc(effectiveAccountId).collection('conversations').doc(`conv_c_${digits}`);
                        await convRef.set({
                          last_message_at: nowIso,
                          last_message_text: replyText.trim(),
                          status: 'open',
                          updatedAt: nowIso,
                        }, { merge: true }).catch(() => {});
                        await convRef.collection('messages').doc(replyMsgId).set({
                          id: replyMsgId,
                          content_text: replyText.trim(),
                          sender_type: 'bot',
                          direction: 'outbound',
                          status: 'sent',
                          created_at: nowIso,
                        }, { merge: true }).catch(() => {});
                      }
                    }
                  }
                } catch (kfErr) {
                  console.warn('[Baileys Keyword Flow] check warning:', kfErr);
                }

                // 2. Chatbot Processor (only if no keyword flow consumed and chatbot is active)
                if (!keywordFlowConsumed) {
                  try {
                    const { processIncomingMessage } = await import('@/lib/chatbot/processor');
                    const result = await processIncomingMessage({
                      accountId: effectiveAccountId,
                      userId: userId,
                      senderJid: jid,
                      messageText: cleanInbound,
                      senderName: pushName || undefined,
                      channel: 'coexistence',
                    });

                    if (result.shouldReply && result.replyText) {
                      if (result.delayMs > 0) {
                        await new Promise((resolve) => setTimeout(resolve, result.delayMs));
                      }
                      await sock.sendMessage(jid, { text: result.replyText });
                      console.log(`[Auto-Reply Chatbot] Dispatched to ${jid} (${result.source}): "${result.replyText.substring(0, 40)}..."`);
                    }
                  } catch (botErr) {
                    console.error('[Auto-Reply Chatbot] Error generating reply:', botErr);
                  }
                }
              })();
            }
          }
        }
      }
    });

    sock.ev.on('connection.update', (update) => {
      // Discard events from stale/replaced sockets
      if (global.waSockets[userId] !== sock) return;

      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        clearTimeout(lockTimer);
        console.log(`New QR code received for user ${userId}`);
        global.waQrs[userId] = qr;
        global.waStatuses[userId] = 'waiting_scan';
        global.waConnectionLocks[userId] = false;

        // Persist QR to disk cache so concurrent routes or serverless instances read it immediately
        try {
          fs.writeFileSync(qrFile, qr, 'utf-8');
        } catch {}
      }

      if (connection === 'close') {
        clearTimeout(lockTimer);
        clearInterval(storeInterval);
        global.waConnectionLocks[userId] = false;

        const statusCode = (lastDisconnect?.error as Boom)?.output?.statusCode;
        console.log(`Connection closed for user ${userId}. StatusCode: ${statusCode}`);

        delete global.waSockets[userId];

        // If disconnection is due to loggedOut (401), bad session, or session replaced - clean up session & stop auto-reconnect loop
        const isLoggedOut = 
          statusCode === DisconnectReason.loggedOut || 
          statusCode === 401 || 
          statusCode === 403 || 
          statusCode === DisconnectReason.badSession || 
          statusCode === DisconnectReason.connectionReplaced;

        if (isLoggedOut) {
          console.warn(`[Baileys] Session logged out / invalid for user ${userId} (StatusCode: ${statusCode}). Wiping session and stopping auto-reconnect.`);
          cleanUserSession(userId);
          return;
        }

        // Backup creds on close only for recoverable disconnects
        backupSessionFolder(authFolder, backupFolder);

        // Auto-reconnect with intelligent backoff (capped at 10 attempts)
        global.waReconnectCounters[userId] = (global.waReconnectCounters[userId] || 0) + 1;
        const retryCount = global.waReconnectCounters[userId];

        if (retryCount > 10) {
          console.warn(`[Baileys] Max reconnect attempts (${retryCount}) reached for user ${userId}. Stopping auto-reconnect.`);
          global.waStatuses[userId] = 'disconnected';
          global.waConnectionLocks[userId] = false;
          return;
        }

        const delay = statusCode === DisconnectReason.restartRequired ? 1500 : Math.min(15000, 2000 * retryCount);

        global.waStatuses[userId] = 'reconnecting';
        console.log(`Scheduling auto-reconnect for user ${userId} in ${delay}ms (Attempt #${retryCount})...`);

        setTimeout(() => {
          if (!global.waSockets[userId] && !global.waConnectionLocks[userId]) {
            connectToWhatsApp(userId);
          }
        }, delay);

      } else if (connection === 'open') {
        clearTimeout(lockTimer);
        console.log(`WhatsApp Coexistence connected successfully for user ${userId}!`);
        global.waStatuses[userId] = 'connected';
        global.waQrs[userId] = null;
        global.waConnectionLocks[userId] = false;
        global.waReconnectCounters[userId] = 0;

        try {
          if (fs.existsSync(qrFile)) fs.rmSync(qrFile, { force: true });
        } catch {}

        // Create fresh backup of confirmed active session
        backupSessionFolder(authFolder, backupFolder);

        // Immediately pre-fetch participating groups in background and populate store
        (async () => {
          try {
            if (typeof sock.groupFetchAllParticipating === 'function') {
              const groups = await sock.groupFetchAllParticipating();
              if (groups && typeof groups === 'object') {
                if (!global.waStores[userId]) global.waStores[userId] = { chats: {}, messages: {} };
                for (const [gid, gdata] of Object.entries(groups)) {
                  global.waStores[userId].chats[gid] = {
                    id: gid,
                    name: (gdata as any).subject || gid,
                    conversationTimestamp: (gdata as any).creation || Math.floor(Date.now() / 1000),
                    unreadCount: 0,
                    type: 'group',
                  };
                }
                try {
                  fs.writeFileSync(storeFile, JSON.stringify(global.waStores[userId]));
                } catch {}
                if (global.cachedBaileysChats) {
                  delete global.cachedBaileysChats[userId];
                }
                console.log(`[Baileys] Successfully pre-fetched ${Object.keys(groups).length} groups for user ${userId}`);
              }
            }
          } catch (gErr) {
            console.warn('[Baileys] Background group pre-fetch warning:', gErr);
          }
        })();

      } else if (connection === 'connecting') {
        if (global.waStatuses[userId] !== 'waiting_scan') {
          global.waStatuses[userId] = 'connecting';
        }
      }
    });

    sock.ev.on('creds.update', async () => {
      await saveCreds();
      backupSessionFolder(authFolder, backupFolder);
    });

  } catch (error) {
    console.error("Error in connectToWhatsApp:", error);
    global.waStatuses[userId] = 'disconnected';
    global.waQrs[userId] = null;
    global.waConnectionLocks[userId] = false;
    delete global.waSockets[userId];
  } finally {
    setTimeout(() => {
      global.waConnectionLocks[userId] = false;
    }, 5000);
  }
}

function formatPhoneNumber(rawJidOrNumber: string): { phone: string; formattedPhone: string } {
  if (!rawJidOrNumber) return { phone: '', formattedPhone: '' };
  const digits = rawJidOrNumber.split('@')[0].split(':')[0].replace(/\D/g, '');
  if (!digits) return { phone: '', formattedPhone: '' };

  let formattedPhone = '+' + digits;
  if (digits.startsWith('91') && digits.length === 12) {
    formattedPhone = `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  } else if (digits.startsWith('1') && digits.length === 11) {
    formattedPhone = `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  } else if (digits.length > 10) {
    formattedPhone = `+${digits.slice(0, 2)} ${digits.slice(2, 6)} ${digits.slice(6)}`;
  }
  return { phone: digits, formattedPhone };
}

export function getStatus(userId: string) {
  if (!userId) {
    return { status: 'disconnected', qr: null, user: null };
  }

  const sock = global.waSockets?.[userId];
  const currentStatus = global.waStatuses?.[userId] || 'disconnected';
  const { authFolder, backupFolder, qrFile } = getSessionPaths(userId);

  // Fallback: If QR in memory is null, check disk cache
  if (!global.waQrs?.[userId]) {
    try {
      if (fs.existsSync(qrFile)) {
        const stats = fs.statSync(qrFile);
        if (Date.now() - stats.mtimeMs < 90_000) {
          global.waQrs[userId] = fs.readFileSync(qrFile, 'utf-8').trim();
        }
      }
    } catch {}
  }

  const readCredsUser = () => {
    for (const folder of [authFolder, backupFolder, `baileys_auth_info_${userId}`, `baileys_auth_info_backup_${userId}`]) {
      const p = path.join(folder, 'creds.json');
      if (fs.existsSync(p)) {
        try {
          const c = JSON.parse(fs.readFileSync(p, 'utf-8'));
          if (c && c.me?.id) {
            const { phone, formattedPhone } = formatPhoneNumber(c.me.id);
            return {
              id: c.me.id,
              name: c.me.name || c.me.verifiedName || 'WhatsApp Account',
              phone,
              formattedPhone,
            };
          }
        } catch {}
      }
    }
    return null;
  };

  // Check if registered credentials exist
  const isRegistered = restoreSessionIfAvailable(authFolder, backupFolder);

  // 1. If active socket with authenticated user exists, return connected
  if (sock && sock.user) {
    global.waStatuses[userId] = 'connected';
    const { phone, formattedPhone } = formatPhoneNumber(sock.user.id || '');
    return {
      status: 'connected',
      qr: null,
      user: {
        id: sock.user.id,
        name: sock.user.name || readCredsUser()?.name || 'WhatsApp Account',
        phone,
        formattedPhone,
      },
    };
  }

  // 2. If QR code is currently available, always prioritize returning it!
  if (global.waQrs?.[userId]) {
    return {
      status: 'waiting_scan',
      qr: global.waQrs[userId],
      user: null,
    };
  }

  // 3. If credentials exist and user is registered, auto-connect in background & report active/connecting
  if (isRegistered) {
    const credsUser = readCredsUser();
    if (!sock && !global.waConnectionLocks[userId]) {
      console.log(`getStatus: Valid session exists on disk for user ${userId}. Proactively connecting...`);
      connectToWhatsApp(userId);
    }
    return {
      status: currentStatus === 'connecting' || currentStatus === 'reconnecting' ? 'connecting' : 'connected',
      qr: null,
      user: credsUser || (sock?.user ? {
        id: sock.user.id,
        name: sock.user.name || 'WhatsApp Account',
        phone: formatPhoneNumber(sock.user.id).phone,
        formattedPhone: formatPhoneNumber(sock.user.id).formattedPhone,
      } : null),
    };
  }

  // 4. If currently generating or connecting
  if (currentStatus === 'connecting' || currentStatus === 'generating' || currentStatus === 'reconnecting') {
    return {
      status: currentStatus,
      qr: global.waQrs[userId] || null,
      user: null,
    };
  }

  return {
    status: currentStatus || 'disconnected',
    qr: global.waQrs[userId] || null,
    user: null,
  };
}
