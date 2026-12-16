const LIGHT_MODE_KEY = 'fuseword.lightMode';

let lightMode: boolean | null = null;

function readInitialLightMode(): boolean {
  try {
    const stored = localStorage.getItem(LIGHT_MODE_KEY);
    if (stored === '1') return true;
    if (stored === '0') return false;
  } catch {
    // Storage unavailable (private mode): fall through to default.
  }
  return false;
}

function applyThemeAttribute(isLight: boolean): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = isLight ? 'light' : 'dark';
  }
}

export function isLightMode(): boolean {
  if (lightMode === null) {
    lightMode = readInitialLightMode();
    applyThemeAttribute(lightMode);
  }
  return lightMode;
}

export function setLightMode(next: boolean): void {
  lightMode = next;
  applyThemeAttribute(next);
  try {
    localStorage.setItem(LIGHT_MODE_KEY, next ? '1' : '0');
  } catch {
    // Persistence is a convenience; visual state is already applied.
  }
}
