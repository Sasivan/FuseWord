import { useEffect, useState } from 'react';

export type Route = {
  pathname: string;
  screen: string | null;
};

const SCREEN_BY_PATH: Record<string, string> = {
  '/': 'landing',
  '/username': 'username',
  '/menu': 'menu',
  '/matchmaking': 'matchmaking',
  '/lobby': 'lobby',
  '/game': 'game',
  '/history': 'history',
  '/guide': 'guide',
  '/result': 'result',
};

const PATH_BY_SCREEN: Record<string, string> = Object.fromEntries(
  Object.entries(SCREEN_BY_PATH).map(([path, screen]) => [screen, path]),
);

export function normalizePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.replace(/\/+$/, '') || '/';
  }
  return pathname === '' ? '/' : pathname;
}

export function pathForScreen(screen: string): string {
  return PATH_BY_SCREEN[screen] ?? '/';
}

export function screenForPath(pathname: string): string | null {
  return SCREEN_BY_PATH[normalizePath(pathname)] ?? null;
}

export function currentRoute(): Route {
  const pathname = normalizePath(window.location.pathname);
  return { pathname, screen: screenForPath(pathname) };
}

export function navigateTo(screen: string): void {
  const path = pathForScreen(screen);
  if (normalizePath(window.location.pathname) === path) return;
  window.history.pushState(null, '', path);
  notifyRouteChange();
}

export function replaceRoute(screen: string): void {
  const path = pathForScreen(screen);
  if (normalizePath(window.location.pathname) === path) return;
  window.history.replaceState(null, '', path);
  notifyRouteChange();
}

type RouteListener = () => void;

const listeners = new Set<RouteListener>();

function notifyRouteChange(): void {
  for (const listener of [...listeners]) listener();
}

function subscribeToRoute(listener: RouteListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function onNativeRouteChange(listener: () => void): () => void {
  window.addEventListener('popstate', listener);
  return () => window.removeEventListener('popstate', listener);
}

export function usePathRoute(): Route {
  const [route, setRoute] = useState<Route>(() => currentRoute());

  useEffect(() => {
    const update = () => setRoute(currentRoute());
    const unsubscribe = subscribeToRoute(update);
    window.addEventListener('popstate', update);
    return () => {
      unsubscribe();
      window.removeEventListener('popstate', update);
    };
  }, []);

  return route;
}
