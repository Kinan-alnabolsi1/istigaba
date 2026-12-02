import { ApiError } from '@istigaba/api-client';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { RoleNotAllowedError } from './errors';
import type {
  AuthApi,
  ChangePasswordRequest,
  CurrentUser,
  LoginRequest,
  RegisterRequest,
  RoleName,
  SecureStorage,
  TokenPair,
} from './types';

/** `offline`: a stored session exists but could not be verified (no network); never a silent logout. */
export type SessionStatus = 'booting' | 'signedOut' | 'signedIn' | 'offline';
export type SignOutReason = 'expired' | 'roleNotAllowed' | null;

/** UI state only (CLAUDE.md §9): no tokens and no server data. */
export interface SessionState {
  status: SessionStatus;
  reason: SignOutReason;
}

export interface SessionControllerOptions {
  storage: SecureStorage;
  /** Lazy because the API client itself needs this controller's token callbacks. */
  getAuthApi: () => AuthApi;
  allowedRole: RoleName;
}

export interface SessionController {
  readonly store: StoreApi<SessionState>;
  getAccessToken(): string | null;
  /** Rotates the refresh token; the new pair is stored before this resolves. */
  refresh(): Promise<string>;
  /** Idempotent: the API client may report expiry once per queued request. */
  expire(): void;
  signIn(credentials: LoginRequest): Promise<CurrentUser>;
  register(body: RegisterRequest): Promise<CurrentUser>;
  signOut(reason?: SignOutReason): Promise<void>;
  changePassword(body: ChangePasswordRequest): Promise<void>;
  /** Restores a stored session on launch; resolves with the user when signed in. */
  bootstrap(): Promise<CurrentUser | null>;
}

const KEY = 'refresh_token';

export function createSessionController(options: SessionControllerOptions): SessionController {
  const { storage, getAuthApi, allowedRole } = options;
  const store = createStore<SessionState>(() => ({ status: 'booting', reason: null }));
  let accessToken: string | null = null;
  let refreshing: Promise<string> | null = null;

  const setState = (status: SessionStatus, reason: SignOutReason = null) =>
    store.setState({ status, reason });

  async function applyPair(pair: TokenPair): Promise<void> {
    await storage.set(KEY, pair.refresh_token);
    accessToken = pair.access_token;
  }

  async function clearLocal(): Promise<void> {
    accessToken = null;
    await storage.remove(KEY);
  }

  async function signOut(reason: SignOutReason = null): Promise<void> {
    const token = await storage.get(KEY);
    try {
      // Revoke server-side while the access token is still available (logout needs a bearer).
      if (token && accessToken) await getAuthApi().logout(token);
    } catch {
      // Best effort: the local session is cleared regardless.
    } finally {
      await clearLocal();
      setState('signedOut', reason);
    }
  }

  async function verifyRole(user: CurrentUser): Promise<CurrentUser> {
    if (user.role !== allowedRole) {
      await signOut('roleNotAllowed');
      throw new RoleNotAllowedError(user.role);
    }
    setState('signedIn');
    return user;
  }

  async function rotate(): Promise<string> {
    const token = await storage.get(KEY);
    if (!token) throw new Error('No stored refresh token');
    const pair = await getAuthApi().refresh(token);
    await applyPair(pair);
    return pair.access_token;
  }

  async function signIn(credentials: LoginRequest): Promise<CurrentUser> {
    await applyPair(await getAuthApi().login(credentials));
    return verifyRole(await getAuthApi().me());
  }

  return {
    store,
    getAccessToken: () => accessToken,

    refresh() {
      refreshing ??= rotate().finally(() => {
        refreshing = null;
      });
      return refreshing;
    },

    expire() {
      if (store.getState().status === 'signedOut') return;
      accessToken = null;
      setState('signedOut', 'expired');
      void storage.remove(KEY).catch(() => undefined);
    },

    signIn,

    async register(body) {
      await getAuthApi().register(body);
      return signIn({ email: body.email, password: body.password });
    },

    signOut,

    async changePassword(body) {
      await applyPair(await getAuthApi().changePassword(body));
    },

    async bootstrap() {
      setState('booting');
      if (!(await storage.get(KEY))) {
        setState('signedOut');
        return null;
      }
      try {
        await this.refresh();
        return await verifyRole(await getAuthApi().me());
      } catch (error) {
        if (error instanceof RoleNotAllowedError) return null;
        if (error instanceof ApiError && error.status === 0) {
          accessToken = null;
          setState('offline');
          return null;
        }
        await clearLocal();
        setState('signedOut', 'expired');
        return null;
      }
    },
  };
}
