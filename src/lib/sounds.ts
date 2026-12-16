import { Howl, Howler } from 'howler';

export type GameSound = 'pass' | 'accept' | 'reject' | 'explosion';
export type AmbientSound = 'ticking' | 'fuse';

const BASE = import.meta.env.BASE_URL;

function makeHowl(file: string, volume: number, loop = false): Howl {
  return new Howl({
    src: [`${BASE}sounds/${file}`],
    volume,
    loop,
    preload: true,
    onloaderror: (_id, error) => {
      console.warn('[fuseword] sound failed to load', file, error);
    },
    onplayerror: (_id, error) => {
      console.warn('[fuseword] sound failed to play', file, error);
    },
  });
}

let sounds: Record<GameSound, Howl> | null = null;

function getSounds(): Record<GameSound, Howl> {
  if (!sounds) {
    sounds = {
      pass: makeHowl('pass.wav', 0.65),
      accept: makeHowl('accept.wav', 0.6),
      reject: makeHowl('reject.wav', 0.55),
      explosion: makeHowl('metal-bang.wav', 0.9),
    };
  }

  return sounds;
}

let ambient: Record<AmbientSound, Howl> | null = null;

function getAmbientSounds(): Record<AmbientSound, Howl> {
  if (!ambient) {
    ambient = {
      ticking: makeHowl('ticking.wav', 0.35, true),
      fuse: makeHowl('fuse.wav', 0.3, true),
    };
  }

  return ambient;
}

const ambientPlayIds = new Map<AmbientSound, number>();

export function startAmbient(sound: AmbientSound): void {
  try {
    if (ambientPlayIds.has(sound)) return;
    const id = getAmbientSounds()[sound].play();
    ambientPlayIds.set(sound, id);
  } catch (error) {
    console.warn('[fuseword] ambient start failed', sound, error);
  }
}

export function stopAmbient(sound: AmbientSound, fadeMs = 300): void {
  try {
    const id = ambientPlayIds.get(sound);
    ambientPlayIds.delete(sound);
    if (id === undefined) return;
    const howl = getAmbientSounds()[sound];
    if (fadeMs > 0) {
      const current = howl.volume(id);
      howl.fade(typeof current === 'number' ? current : howl.volume(), 0, fadeMs, id);
      window.setTimeout(() => howl.stop(id), fadeMs + 50);
    } else {
      howl.stop(id);
    }
  } catch (error) {
    console.warn('[fuseword] ambient stop failed', sound, error);
  }
}

export function stopAllAmbient(): void {
  for (const sound of ['ticking', 'fuse'] as const) {
    stopAmbient(sound);
  }
}

const MUTE_KEY = 'fuseword.sound.muted';

let muted: boolean | null = null;

function readInitialMuted(): boolean {
  try {
    const stored = localStorage.getItem(MUTE_KEY);
    if (stored === '1') return true;
    if (stored === '0') return false;
  } catch {
    // ignore
  }
  return true;
}

export function setSoundMuted(next: boolean): void {
  muted = next;
  Howler.mute(next);
  try {
    localStorage.setItem(MUTE_KEY, next ? '1' : '0');
  } catch {
    // ignore
  }
}

export function isSoundMuted(): boolean {
  if (muted === null) {
    muted = readInitialMuted();
    Howler.mute(muted);
  }
  return muted;
}

const VOLUME_KEY = 'fuseword.sound.volume';

let volume: number | null = null;

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(1, Math.max(0, value));
}

function readInitialVolume(): number {
  try {
    const stored = localStorage.getItem(VOLUME_KEY);
    if (stored !== null) return clampVolume(Number(stored));
  } catch {
    // ignore
  }
  return 1;
}

export function getSoundVolume(): number {
  if (volume === null) {
    volume = readInitialVolume();
    Howler.volume(volume);
  }
  return volume;
}

export function setSoundVolume(next: number): void {
  volume = clampVolume(next);
  Howler.volume(volume);
  try {
    localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    // ignore
  }
}

export function playSound(sound: GameSound): void {
  try {
    getSounds()[sound].play();
  } catch (error) {
    console.warn('[fuseword] sound playback failed', sound, error);
  }
}
