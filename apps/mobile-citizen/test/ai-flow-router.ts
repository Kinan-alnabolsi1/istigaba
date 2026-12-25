// S8 P5 full-flow router stand-in (no screen imports, so the expo-router mock can require it):
// an in-memory stack. push/replace/back/dismissTo change it; `useLocalSearchParams` reads the top
// route's params. Use with: jest.mock('expo-router', () => require('./ai-flow-router').routerMock);
import { createContext, useContext, useSyncExternalStore } from 'react';

export interface Route {
  pathname: string;
  params: Record<string, string>;
}
type Href = string | { pathname: string; params?: Record<string, string> };
export interface NavCall {
  action: 'push' | 'replace' | 'back' | 'dismissTo';
  route: Route | null;
}

let stack: Route[] = [];
/** Identity of a mounted stack screen: kept when `dismissTo` returns to it with new params. */
const screenIds = new WeakMap<Route, number>();
let nextScreenId = 0;
export function screenId(route: Route): number {
  let id = screenIds.get(route);
  if (id === undefined) {
    id = nextScreenId++;
    screenIds.set(route, id);
  }
  return id;
}
/** The route of the screen that reads its params (StackScreens); without it the top route is used. */
export const RouteContext = createContext<Route | null>(null);
let version = 0;
const listeners = new Set<() => void>();
export const navCalls: NavCall[] = [];

function toRoute(href: Href): Route {
  return typeof href === 'string'
    ? { pathname: href, params: {} }
    : { pathname: href.pathname, params: { ...(href.params ?? {}) } };
}

function set(next: Route[], call: NavCall) {
  stack = next;
  version += 1;
  navCalls.push(call);
  for (const listener of [...listeners]) listener();
}

export const router = {
  push: (href: Href) => {
    const route = toRoute(href);
    set([...stack, route], { action: 'push', route });
  },
  replace: (href: Href) => {
    const route = toRoute(href);
    set([...stack.slice(0, -1), route], { action: 'replace', route });
  },
  back: () => set(stack.slice(0, -1), { action: 'back', route: null }),
  dismissTo: (href: Href) => {
    const route = toRoute(href);
    let index = -1;
    stack.forEach((r, i) => {
      if (r.pathname === route.pathname) index = i;
    });
    const existing = stack[index];
    if (existing) screenIds.set(route, screenId(existing));
    set(index >= 0 ? [...stack.slice(0, index), route] : [route], { action: 'dismissTo', route });
  },
  canGoBack: () => stack.length > 1,
};

/** Starts a flow: home below, then the given route (as the home card opens the assistant). */
export function startAt(pathname: string, params: Record<string, string> = {}) {
  stack = [
    { pathname: '/', params: {} },
    { pathname, params },
  ];
  version += 1;
  navCalls.length = 0;
}

export const currentRoute = (): Route | undefined => stack[stack.length - 1];

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export function useTop(): { route: Route | undefined; version: number } {
  const v = useSyncExternalStore(subscribe, () => version);
  return { route: stack[stack.length - 1], version: v };
}

/** Every route of the stack, bottom first. */
export function useStack(): Route[] {
  useSyncExternalStore(subscribe, () => version);
  return stack;
}

function useParams(): Record<string, string> {
  const own = useContext(RouteContext);
  return (own ?? stack[stack.length - 1])?.params ?? {};
}

export const routerMock = {
  useRouter: () => router,
  useLocalSearchParams: useParams,
};
