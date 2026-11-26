import { EventEmitter } from 'events';

// Global Event Emitter singleton across Next.js server runtime
declare global {
  // eslint-disable-next-line no-var
  var coexistenceBus: EventEmitter | undefined;
}

if (!global.coexistenceBus) {
  global.coexistenceBus = new EventEmitter();
  global.coexistenceBus.setMaxListeners(200);
}

export const coexistenceBus = global.coexistenceBus;

export interface RealtimeMessagePayload {
  userId: string;
  accountId?: string;
  jid: string;
  message: any;
  chatSummary?: {
    id: string;
    name?: string;
    lastMessage: string;
    conversationTimestamp: number;
    unreadCount?: number;
    type?: 'group' | 'direct';
  };
}

export function emitCoexistenceMessage(payload: RealtimeMessagePayload) {
  try {
    coexistenceBus.emit('new_message', payload);
    if (payload.jid) {
      coexistenceBus.emit(`chat:${payload.jid}`, payload);
    }
  } catch (err) {
    console.warn('[coexistenceBus] emit error:', err);
  }
}
