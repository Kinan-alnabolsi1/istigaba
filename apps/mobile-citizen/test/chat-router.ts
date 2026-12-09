// S9 chat test router (no screen imports, so the expo-router mock can require it): an in-memory stack
// where every screen below the top stays mounted, as in a native stack. `useLocalSearchParams` reads
// the params of the screen that calls it, and `useFocusEffect` runs its effect when that screen
// becomes the top of the stack and its cleanup when it stops being the top or unmounts (the
// expo-router contract). Use with: jest.mock('expo-router', () => require('./chat-router').routerMock);
import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';

export interface Route {
  pathname: string;
  params: Record<string, string>;
  /** Unique per push, so a screen opened again mounts as a new screen. */
  key: number;
}
type Href = string | { pathname: string; params?: Record<string, string> };

let stack: Route[] = [];
let version = 0;
let nextKey = 1;
const listeners = new Set<() => void>();
export const navCalls: string[] = [];

function toRoute(href: Href): Route {
  const route =
    typeof href === 'string'
      ? { pathname: href, params: {} }
      : { pathname: href.pathname, params: { ...(href.params ?? {}) } };
  nextKey += 1;
  return { ...route, key: nextKey };
}

function set(next: Route[], call: string) {
  stack = next;
  version += 1;
  navCalls.push(call);
  for (const listener of [...listeners]) listener();
}

export const router = {
  push: (href: Href) => {
    const route = toRoute(href);
    set([...stack, route], `push ${route.pathname}`);
  },
  replace: (href: Href) => {
    const route = toRoute(href);
    set([...stack.slice(0, -1), route], `replace ${route.pathname}`);
  },
  back: () => set(stack.slice(0, -1), 'back'),
  dismissTo: (href: Href) => {
    const route = toRoute(href);
    const index = stack.findIndex((r) => r.pathname === route.pathname);
    set(index >= 0 ? [...stack.slice(0, index), route] : [route], `dismissTo ${route.pathname}`);
  },
  canGoBack: () => stack.length > 1,
};

/** Starts at the given route with home below it. */
export function startAt(pathname: string, params: Record<string, string> = {}) {
  nextKey += 2;
  stack = [
    { pathname: '/', params: {}, key: nextKey - 1 },
    { pathname, params, key: nextKey },
  ];
  version += 1;
  navCalls.length = 0;
  for (const listener of [...listeners]) listener();
}

export const currentRoute = (): Route | undefined => stack[stack.length - 1];

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The whole stack; re-renders on every change. */
export function useStack(): Route[] {
  useSyncExternalStore(subscribe, () => version);
  return stack;
}

/** The index of the screen being rendered (set by the harness around each screen). */
export const RouteIndex = createContext<number | null>(null);

function useOwnIndex(): number {
  const index = useContext(RouteIndex);
  const all = useStack();
  return index ?? all.length - 1;
}

export const routerMock = {
  useRouter: () => router,
  useLocalSearchParams: () => {
    const index = useOwnIndex();
    return stack[index]?.params ?? {};
  },
  useFocusEffect: (effect: () => void | (() => void)) => {
    const index = useOwnIndex();
    const focused = index === stack.length - 1;
    useEffect(() => {
      if (!focused) return undefined;
      return effect() ?? undefined;
    }, [focused, effect]);
  },
};
