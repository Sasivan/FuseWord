import { useEffect, useState } from 'react';
import { checkUsernameInFirestore } from './firebase.js';
import { API_BASE_URL } from './socket.js';

const CLIENT_TOKEN_KEY = 'fuseword.clientToken';

export type UsernameAvailabilityStatus = 'empty' | 'invalid' | 'checking' | 'valid' | 'taken';

export type UsernameCheckState = {
  status: UsernameAvailabilityStatus;
  badgeText: string;
  detailText: string;
};

export const RANDOM_PLAYER_NAMES = [
  'Cinder',
  'Flint',
  'Kestrel',
  'Quartz',
  'Bramble',
  'Spark',
  'Viper',
  'Cobalt',
  'Ember',
  'Falcon',
  'Cipher',
  'Tinder',
] as const;

export function pickDefaultNickname(): string {
  const base =
    RANDOM_PLAYER_NAMES[Math.floor(Math.random() * RANDOM_PLAYER_NAMES.length)] ?? 'Spark';
  const suffix = Math.floor(10 + Math.random() * 89);
  return `${base}${suffix}`;
}

export function getClientUsernameToken(): string {
  if (typeof window === 'undefined') return 'server';
  try {
    const existing = window.localStorage.getItem(CLIENT_TOKEN_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `tok_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(CLIENT_TOKEN_KEY, generated);
    return generated;
  } catch {
    return `mem_${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function validateUsernameFormat(
  raw: string,
): { valid: true; cleaned: string } | { valid: false; message: string } {
  const cleaned = raw.trim();
  if (cleaned.length < 2) {
    return { valid: false, message: 'Enter at least 2 characters.' };
  }
  if (cleaned.length > 24) {
    return { valid: false, message: 'Keep username under 24 characters.' };
  }
  for (const ch of cleaned) {
    const code = ch.charCodeAt(0);
    if (code <= 0x1f || code === 0x7f || ch === '<' || ch === '>') {
      return { valid: false, message: 'Contains unsupported characters.' };
    }
  }
  if (/^bot\d+$/i.test(cleaned)) {
    return { valid: false, message: 'Names like Bot1 are reserved for AI.' };
  }
  return { valid: true, cleaned };
}

export async function claimServerUsername(
  rawName: string,
  previousName?: string | null,
): Promise<{ ok: true; displayName: string } | { ok: false; reason: 'invalid' | 'taken' }> {
  const format = validateUsernameFormat(rawName);
  if (!format.valid) {
    return { ok: false, reason: 'invalid' };
  }
  try {
    const res = await fetch(`${API_BASE_URL}/api/username/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: format.cleaned,
        token: getClientUsernameToken(),
        ...(previousName ? { previousName } : {}),
      }),
    });
    const data = (await res.json().catch(() => null)) as
      | { available?: boolean; displayName?: string; reason?: 'invalid' | 'taken' }
      | null;
    if (res.ok && data?.available) {
      return { ok: true, displayName: data.displayName ?? format.cleaned };
    }
    return { ok: false, reason: data?.reason === 'invalid' ? 'invalid' : 'taken' };
  } catch {
    return { ok: true, displayName: format.cleaned };
  }
}

export async function checkUsernameAvailability(
  rawName: string,
  options?: { uid?: string | null; signal?: AbortSignal },
): Promise<UsernameCheckState> {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return {
      status: 'empty',
      badgeText: '',
      detailText: 'Enter a unique username (2–24 characters).',
    };
  }

  const format = validateUsernameFormat(trimmed);
  if (!format.valid) {
    return {
      status: 'invalid',
      badgeText: 'Invalid',
      detailText: format.message,
    };
  }

  const token = getClientUsernameToken();
  const [serverOutcome, firestoreOutcome] = await Promise.allSettled([
    fetch(
      `${API_BASE_URL}/api/username/check?name=${encodeURIComponent(format.cleaned)}&token=${encodeURIComponent(token)}`,
      { signal: options?.signal },
    ).then(async (res) => {
      if (!res.ok) return { available: true, reason: undefined } as const;
      return (await res.json()) as { available?: boolean; reason?: 'invalid' | 'taken' };
    }),
    checkUsernameInFirestore(format.cleaned, options?.uid),
  ]);

  if (options?.signal?.aborted) {
    return {
      status: 'checking',
      badgeText: 'Checking…',
      detailText: 'Checking username availability…',
    };
  }

  if (serverOutcome.status === 'fulfilled') {
    if (serverOutcome.value.reason === 'invalid') {
      return {
        status: 'invalid',
        badgeText: 'Invalid',
        detailText: 'Please choose another username.',
      };
    }
    if (serverOutcome.value.available === false) {
      return {
        status: 'taken',
        badgeText: 'Taken',
        detailText: `"${format.cleaned}" is already taken.`,
      };
    }
  }

  if (firestoreOutcome.status === 'fulfilled' && firestoreOutcome.value === 'taken') {
    return {
      status: 'taken',
      badgeText: 'Taken',
      detailText: `"${format.cleaned}" is already taken.`,
    };
  }

  return {
    status: 'valid',
    badgeText: 'Valid',
    detailText: `"${format.cleaned}" is available.`,
  };
}

export function useUsernameAvailability(
  rawName: string,
  options?: { uid?: string | null; enabled?: boolean },
): UsernameCheckState {
  const enabled = options?.enabled ?? true;
  const uid = options?.uid ?? null;
  const trimmed = rawName.trim();
  const format = trimmed ? validateUsernameFormat(trimmed) : null;
  const syncState: UsernameCheckState | null = !enabled
    ? null
    : !trimmed
      ? {
          status: 'empty',
          badgeText: '',
          detailText: 'Enter a unique username (2–24 characters).',
        }
      : format && !format.valid
        ? {
            status: 'invalid',
            badgeText: 'Invalid',
            detailText: format.message,
          }
        : null;

  const [asyncResult, setAsyncResult] = useState<{
    key: string;
    result: UsernameCheckState;
  } | null>(null);

  const checkKey = `${trimmed.toLowerCase()}::${uid ?? 'guest'}`;

  useEffect(() => {
    if (!enabled || !trimmed || (format && !format.valid)) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void checkUsernameAvailability(trimmed, { uid, signal: controller.signal }).then((result) => {
        if (!controller.signal.aborted) {
          setAsyncResult({ key: checkKey, result });
        }
      });
    }, 180);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [enabled, trimmed, uid, checkKey, format]);

  if (syncState) return syncState;
  if (!enabled) {
    return {
      status: 'checking',
      badgeText: 'Connecting…',
      detailText: 'Connecting to server…',
    };
  }
  if (asyncResult && asyncResult.key === checkKey) {
    return asyncResult.result;
  }
  return {
    status: 'checking',
    badgeText: 'Checking…',
    detailText: 'Checking username availability…',
  };
}
