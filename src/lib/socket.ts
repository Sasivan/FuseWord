import { io, type Socket } from 'socket.io-client';
import { PROTOCOL_VERSION, type ClientMessage, type ServerMessage } from '@fuseword/protocol';
import { getCookie, setCookie } from './cookies.js';

const MESSAGE_EVENT = 'message';
const STORAGE_KEY = 'fuseword.session';
const NICKNAME_COOKIE = 'fw_username';
const NICKNAME_STORAGE_KEY = 'fuseword.nickname';

export const API_BASE_URL: string =
  (import.meta.env.VITE_SERVER_URL as string | undefined)?.replace(/\/+$/, '') ?? '';

export const SERVER_URL: string =
  API_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : '');

export type StoredSession = {
  roomCode: string;
  playerId: string;
  resumeToken: string;
};

export function loadStoredSession(): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      typeof parsed.playerId === 'string' &&
      typeof parsed.resumeToken === 'string'
    ) {
      return {
        roomCode: parsed.roomCode,
        playerId: parsed.playerId,
        resumeToken: parsed.resumeToken,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function storeSession(session: StoredSession): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Storage unavailable: play continues without reconnect persistence.
  }
}

export function clearStoredSession(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

const PREFS_KEY = 'fuseword.prefs';

export type StoredPrefs = {
  nickname?: string;
  roomCode?: string;
};

export function loadStoredPrefs(): StoredPrefs {
  try {
    const raw = sessionStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<StoredPrefs>;
    return {
      nickname: typeof parsed.nickname === 'string' ? parsed.nickname : undefined,
      roomCode: typeof parsed.roomCode === 'string' ? parsed.roomCode : undefined,
    };
  } catch {
    return {};
  }
}

export function storeStoredPrefs(patch: StoredPrefs): void {
  try {
    const next = { ...loadStoredPrefs(), ...patch };
    sessionStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  if (typeof patch.nickname === 'string') {
    const clean = patch.nickname.trim();
    if (clean.length >= 2) {
      setCookie(NICKNAME_COOKIE, clean);
      try {
        localStorage.setItem(NICKNAME_STORAGE_KEY, clean);
      } catch {
        // ignore storage quota errors
      }
    }
  }
}

export function loadStoredNickname(): string {
  const fromCookie = getCookie(NICKNAME_COOKIE)?.trim() ?? '';
  if (fromCookie.length >= 2) return fromCookie;
  const fromSession = loadStoredPrefs().nickname?.trim() ?? '';
  if (fromSession.length >= 2) return fromSession;
  try {
    const fromLocal = localStorage.getItem(NICKNAME_STORAGE_KEY)?.trim() ?? '';
    if (fromLocal.length >= 2) return fromLocal;
  } catch {
    // ignore
  }
  return '';
}

export function loadStoredRoomCode(): string {
  return loadStoredPrefs().roomCode ?? loadStoredSession()?.roomCode ?? '';
}

const JOINED_ROOMS_KEY = 'fuseword.joinedRooms';
const REJOIN_CREDS_KEY = 'fuseword.rejoinCreds';

export function loadJoinedRooms(): string[] {
  try {
    const raw = localStorage.getItem(JOINED_ROOMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c): c is string => typeof c === 'string' && c.length > 0).slice(0, 20);
  } catch {
    return [];
  }
}

export function rememberJoinedRoom(roomCode: string): string[] {
  const normalized = roomCode.trim().toUpperCase();
  if (!normalized) return loadJoinedRooms();
  const next = [normalized, ...loadJoinedRooms().filter((c) => c !== normalized)].slice(0, 20);
  try {
    localStorage.setItem(JOINED_ROOMS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

function loadRejoinCredsMap(): Record<string, StoredSession> {
  try {
    const raw = localStorage.getItem(REJOIN_CREDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, StoredSession>;
  } catch {
    return {};
  }
}

export function storeRejoinSession(session: StoredSession): void {
  const code = session.roomCode.trim().toUpperCase();
  if (!code) return;
  try {
    const map = loadRejoinCredsMap();
    map[code] = { ...session, roomCode: code };
    localStorage.setItem(REJOIN_CREDS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function loadRejoinSession(roomCode: string): StoredSession | null {
  const code = roomCode.trim().toUpperCase();
  if (!code) return null;
  const entry = loadRejoinCredsMap()[code];
  if (
    entry &&
    typeof entry.roomCode === 'string' &&
    typeof entry.playerId === 'string' &&
    typeof entry.resumeToken === 'string'
  ) {
    return entry;
  }
  return null;
}

export function clearRejoinSession(roomCode: string): void {
  const code = roomCode.trim().toUpperCase();
  if (!code) return;
  try {
    const map = loadRejoinCredsMap();
    if (code in map) {
      delete map[code];
      localStorage.setItem(REJOIN_CREDS_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore
  }
}

export function connectSocket(): Socket {
  return io(SERVER_URL, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 12,
    reconnectionDelay: 600,
    reconnectionDelayMax: 3000,
  });
}

export function send(socket: Socket, message: ClientMessage): void {
  socket.emit(MESSAGE_EVENT, { ...message, v: PROTOCOL_VERSION });
}

export function onServerMessage(
  socket: Socket,
  handler: (message: ServerMessage) => void,
): void {
  socket.on(MESSAGE_EVENT, handler as (payload: unknown) => void);
}
