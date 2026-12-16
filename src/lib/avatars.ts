import { createAvatar, type Style } from '@dicebear/core';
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

export function loadStoredAvatarId(): string {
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
  try {
    window.localStorage.setItem(STORAGE_KEY, avatarId);
  } catch {
    // ignore storage errors
  }
}
