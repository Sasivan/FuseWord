import { createAvatar, type Style } from '@dicebear/core';
import { getCookie, setCookie } from './cookies.js';
import {
  adventurer,
  botttsNeutral,
  lorelei,
  notionists,
  pixelArt,
  thumbs,
} from '@dicebear/collection';

export type AvatarPackKey =
  | 'bots'
  | 'adventurer'
  | 'lorelei'
  | 'pixel'
  | 'notionists'
  | 'thumbs';

export type AvatarOption = {
  id: string;
  label: string;
  pack: AvatarPackKey;
  seed: string;
};

export const AVATAR_PACKS: ReadonlyArray<{ key: AvatarPackKey | 'all'; label: string }> = [
  { key: 'all', label: 'All (60)' },
  { key: 'bots', label: 'Bots' },
  { key: 'adventurer', label: 'Adventurer' },
  { key: 'lorelei', label: 'Lorelei' },
  { key: 'pixel', label: 'Pixel' },
  { key: 'notionists', label: 'Sketch' },
  { key: 'thumbs', label: 'Thumbs' },
];

const PACK_SEEDS: Record<AvatarPackKey, readonly string[]> = {
  bots: [
    'Circuit',
    'Spark',
    'Bolt',
    'Quartz',
    'Relay',
    'Pulse',
    'Vektor',
    'Cobalt',
    'Dynamo',
    'Cipher',
  ],
  adventurer: [
    'Aria',
    'Rowan',
    'Kairo',
    'Sora',
    'Nolan',
    'Mina',
    'Tessa',
    'Devon',
    'Juno',
    'Ezra',
  ],
  lorelei: [
    'Clara',
    'Hana',
    'Iris',
    'Nadia',
    'Freya',
    'Maya',
    'Vera',
    'Elena',
    'Sienna',
    'Lina',
  ],
  pixel: [
    'Arcade',
    'Sprite',
    'Byte',
    'Voxel',
    'Nova',
    'Glitch',
    'Pixel',
    'Quest',
    'Orbit',
    'Laser',
  ],
  notionists: [
    'Theo',
    'Milo',
    'Ada',
    'Otis',
    'Rory',
    'Cleo',
    'Hugo',
    'Bram',
    'Faye',
    'Wren',
  ],
  thumbs: [
    'Ember',
    'Flint',
    'Ash',
    'Cinder',
    'Blaze',
    'Prism',
    'Echo',
    'Drift',
    'Kite',
    'Spire',
  ],
};

const PACK_PREFIX: Record<AvatarPackKey, string> = {
  bots: 'bot',
  adventurer: 'adv',
  lorelei: 'lor',
  pixel: 'pix',
  notionists: 'not',
  thumbs: 'thm',
};

const PACK_STYLE: Record<AvatarPackKey, Style<Record<string, unknown>>> = {
  bots: botttsNeutral as Style<Record<string, unknown>>,
  adventurer: adventurer as Style<Record<string, unknown>>,
  lorelei: lorelei as Style<Record<string, unknown>>,
  pixel: pixelArt as Style<Record<string, unknown>>,
  notionists: notionists as Style<Record<string, unknown>>,
  thumbs: thumbs as Style<Record<string, unknown>>,
};

export const AVATAR_CATALOG: readonly AvatarOption[] = (
  Object.keys(PACK_SEEDS) as AvatarPackKey[]
).flatMap((pack) =>
  PACK_SEEDS[pack].map((seed, idx) => ({
    id: `${PACK_PREFIX[pack]}-${String(idx + 1).padStart(2, '0')}`,
    label: seed,
    pack,
    seed: `fuseword-${pack}-${seed}`,
  })),
);

const AVATAR_MAP = new Map<string, AvatarOption>(
  AVATAR_CATALOG.map((item) => [item.id, item]),
);

const DATA_URI_CACHE = new Map<string, string>();

export const DEFAULT_AVATAR_ID = 'adv-01';
const STORAGE_KEY = 'fuseword.avatarId';

export function isValidAvatarId(id: string | null | undefined): id is string {
  return typeof id === 'string' && AVATAR_MAP.has(id);
}

export function sanitizeAvatarUrl(url: string | null | undefined): string | undefined {
  if (typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (trimmed.length < 10) return undefined;
  if (
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/webp;base64,')
  ) {
    if (trimmed.length > 260_000) return undefined;
    return trimmed;
  }
  if (trimmed.length > 512) return undefined;
  if (!trimmed.startsWith('https://') || /\s/.test(trimmed)) return undefined;
  return trimmed;
}

export const CUSTOM_AVATAR_EVENT = 'fuseword:custom-avatar-change';

export type AvatarSourceMode = 'catalog' | 'custom' | 'google';

function customAvatarStorageKey(uid?: string | null): string {
  return uid ? `fuseword.customAvatar.${uid}` : 'fuseword.customAvatar.guest';
}

function avatarSourceStorageKey(uid?: string | null): string {
  return uid ? `fuseword.avatarSource.${uid}` : 'fuseword.avatarSource.guest';
}

export function loadAvatarSourceMode(uid?: string | null): AvatarSourceMode {
  try {
    const raw = window.localStorage.getItem(avatarSourceStorageKey(uid));
    if (raw === 'catalog' || raw === 'custom' || raw === 'google') return raw;
  } catch {
    // ignore storage errors
  }
  return loadCustomAvatarDataUrl(uid) ? 'custom' : 'google';
}

export function storeAvatarSourceMode(mode: AvatarSourceMode, uid?: string | null): void {
  try {
    window.localStorage.setItem(avatarSourceStorageKey(uid), mode);
    window.dispatchEvent(new Event(CUSTOM_AVATAR_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function loadCustomAvatarDataUrl(uid?: string | null): string | undefined {
  try {
    const raw = window.localStorage.getItem(customAvatarStorageKey(uid));
    return sanitizeAvatarUrl(raw);
  } catch {
    return undefined;
  }
}

export function storeCustomAvatarDataUrl(dataUrl: string, uid?: string | null): boolean {
  const safe = sanitizeAvatarUrl(dataUrl);
  if (!safe) return false;
  try {
    window.localStorage.setItem(customAvatarStorageKey(uid), safe);
    window.localStorage.setItem(avatarSourceStorageKey(uid), safe.startsWith('https://') ? 'google' : 'custom');
    window.dispatchEvent(new Event(CUSTOM_AVATAR_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function clearCustomAvatarDataUrl(uid?: string | null): void {
  try {
    window.localStorage.removeItem(customAvatarStorageKey(uid));
    window.localStorage.setItem(avatarSourceStorageKey(uid), 'catalog');
    window.dispatchEvent(new Event(CUSTOM_AVATAR_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function getAvatarDataUri(avatarId?: string | null): string {
  const resolvedId = isValidAvatarId(avatarId) ? avatarId : DEFAULT_AVATAR_ID;
  const cached = DATA_URI_CACHE.get(resolvedId);
  if (cached) return cached;

  const entry = AVATAR_MAP.get(resolvedId) ?? AVATAR_CATALOG[0];
  const style = PACK_STYLE[entry.pack];
  const uri = createAvatar(style, {
    seed: entry.seed,
    size: 96,
    radius: 50,
    backgroundColor: ['181b20', '20242b', '262b33'],
  }).toDataUri();

  DATA_URI_CACHE.set(resolvedId, uri);
  return uri;
}

const AVATAR_COOKIE = 'fw_avatar';

export function loadStoredAvatarId(): string {
  const fromCookie = getCookie(AVATAR_COOKIE);
  if (isValidAvatarId(fromCookie)) return fromCookie;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (isValidAvatarId(raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_AVATAR_ID;
}

export function storeAvatarId(avatarId: string): void {
  if (!isValidAvatarId(avatarId)) return;
  setCookie(AVATAR_COOKIE, avatarId);
  try {
    window.localStorage.setItem(STORAGE_KEY, avatarId);
  } catch {
    // ignore storage errors
  }
}
