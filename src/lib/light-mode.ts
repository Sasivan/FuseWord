export type AppThemeId = 'crimson' | 'light' | 'amber' | 'emerald' | 'cobalt';

export type AppThemeMeta = {
  id: AppThemeId;
  label: string;
  bg: string;
  surface: string;
  accent: string;
  isLight: boolean;
};

export const APP_THEMES: readonly AppThemeMeta[] = [
  {
    id: 'crimson',
    label: 'Crimson Black',
    bg: '#0b0c0f',
    surface: '#14161c',
    accent: '#e5484d',
    isLight: false,
  },
  {
    id: 'light',
    label: 'Crimson Paper',
    bg: '#f7f5f4',
    surface: '#ffffff',
    accent: '#dc2626',
    isLight: true,
  },
  {
    id: 'amber',
    label: 'Obsidian Gold',
    bg: '#0d0f13',
    surface: '#161920',
    accent: '#f59e0b',
    isLight: false,
  },
  {
    id: 'emerald',
    label: 'Shadow Mint',
    bg: '#0a0f0d',
    surface: '#121a16',
    accent: '#10b981',
    isLight: false,
  },
  {
    id: 'cobalt',
    label: 'Midnight Cobalt',
    bg: '#0b0f17',
    surface: '#131a27',
    accent: '#3b82f6',
    isLight: false,
  },
] as const;

const THEME_KEY = 'fuseword.theme';
const LAST_DARK_KEY = 'fuseword.lastDarkTheme';
const LEGACY_LIGHT_MODE_KEY = 'fuseword.lightMode';

let currentTheme: AppThemeId | null = null;

function isValidThemeId(value: string | null): value is AppThemeId {
  return APP_THEMES.some((t) => t.id === value);
}

function readInitialTheme(): AppThemeId {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (isValidThemeId(stored)) return stored;
    const legacy = localStorage.getItem(LEGACY_LIGHT_MODE_KEY);
    if (legacy === '1') return 'light';
  } catch {
    // Storage unavailable (private mode): fall through to default.
  }
  return 'crimson';
}

function applyThemeAttribute(themeId: AppThemeId): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = themeId;
    document.documentElement.dataset.accent =
      themeId === 'light' ? getLastDarkTheme() : themeId;
  }
}

export function getTheme(): AppThemeId {
  if (currentTheme === null) {
    currentTheme = readInitialTheme();
    applyThemeAttribute(currentTheme);
  }
  return currentTheme;
}

export function setTheme(next: AppThemeId): void {
  currentTheme = next;
  try {
    localStorage.setItem(THEME_KEY, next);
    localStorage.setItem(LEGACY_LIGHT_MODE_KEY, next === 'light' ? '1' : '0');
    if (next !== 'light') {
      localStorage.setItem(LAST_DARK_KEY, next);
    }
  } catch {
    // Persistence is a convenience; visual state is already applied.
  }
  applyThemeAttribute(next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('fuseword:theme-change', { detail: next }));
  }
}

export function getLastDarkTheme(): AppThemeId {
  try {
    const stored = localStorage.getItem(LAST_DARK_KEY);
    if (isValidThemeId(stored) && stored !== 'light') return stored;
  } catch {
    // Ignore storage read failures
  }
  return 'crimson';
}

export function isLightMode(): boolean {
  return getTheme() === 'light';
}

export function setLightMode(next: boolean): void {
  setTheme(next ? 'light' : getLastDarkTheme());
}
