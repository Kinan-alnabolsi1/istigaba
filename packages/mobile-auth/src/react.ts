import { createApiClient, isApiError, type ApiClient, type Language } from '@istigaba/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { useStore } from 'zustand';
import type { ApiTarget } from './api-target';
import { createAuthApi } from './auth-api';
import { RoleNotAllowedError } from './errors';
import { createSessionController, type SessionController, type SessionState } from './session';
import type {
  AuthApi,
  ChangePasswordRequest,
  CurrentUser,
  LoginRequest,
  RegisterRequest,
  SecureStorage,
  UpdateProfileRequest,
} from './types';

export const ME_QUERY_KEY = ['me'] as const;

const MOBILE_APPLICATION_BY_ROLE = {
  Citizen: 'mobile-citizen',
  'Field Unit Representative': 'mobile-field',
} as const satisfies Record<string, NonNullable<LoginRequest['application']>>;

/**
 * Prism example of GET /me per app, used only on the mock target (S7 P8a, Track A approval in
 * CONTRACT_NOTES_TRACK_B.md). Prism's default is `citizen`, so the citizen app needs none.
 */
const MOCK_ME_EXAMPLE_BY_ROLE: Partial<Record<keyof typeof MOBILE_APPLICATION_BY_ROLE, string>> = {
  'Field Unit Representative': 'fieldUnitRepresentative',
};

export interface MobileAuthOptions {
  baseURL: string;
  storage: SecureStorage;
  getLanguage: () => Language;
  allowedRole: keyof typeof MOBILE_APPLICATION_BY_ROLE;
  timeoutMs?: number;
  /**
   * UUID v4 generator for `Idempotency-Key` (D-10). React Native's Hermes runtime has no
   * `crypto.randomUUID`, so apps that send idempotent requests pass one (e.g. `expo-crypto`).
   */
  generateId?: () => string;
  /**
   * The app's resolved API target (`resolveApiTarget`). Only `mock` (Prism) adds the role's
   * `Prefer: example=…` to GET /me; the real API and an omitted target never get it.
   */
  apiTarget?: ApiTarget;
}

export interface MobileAuth {
  api: ApiClient;
  authApi: AuthApi;
  session: SessionController;
  useSession<T>(selector: (state: SessionState) => T): T;
  /** Runs the launch-time session restore once; returns a retry for the offline state. */
  useBootstrap(): () => void;
  useMe(): ReturnType<typeof useQuery<CurrentUser>>;
  useLogin(): ReturnType<typeof useMutation<CurrentUser, unknown, LoginRequest>>;
  useRegister(): ReturnType<typeof useMutation<CurrentUser, unknown, RegisterRequest>>;
  useLogout(): ReturnType<typeof useMutation<void, unknown, void>>;
  useUpdateProfile(): ReturnType<typeof useMutation<CurrentUser, unknown, UpdateProfileRequest>>;
  useChangePassword(): ReturnType<typeof useMutation<void, unknown, ChangePasswordRequest>>;
  useLocationConsent(): ReturnType<typeof useMutation<void, unknown, boolean>>;
}

/** Wires the shared API client to a session controller and exposes the auth hooks. */
export function createMobileAuth(options: MobileAuthOptions): MobileAuth {
  let authApi: AuthApi | null = null;
  const getAuthApi = (): AuthApi => {
    if (!authApi) throw new Error('Auth API used before initialisation');
    return authApi;
  };
  const session = createSessionController({
    storage: options.storage,
    getAuthApi,
    allowedRole: options.allowedRole,
  });
  const api = createApiClient({
    baseURL: options.baseURL,
    getAccessToken: session.getAccessToken,
    refresh: () => session.refresh(),
    onSessionExpired: () => session.expire(),
    getLanguage: options.getLanguage,
    ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    ...(options.generateId ? { generateId: options.generateId } : {}),
  });
  const meExample =
    options.apiTarget === 'mock' ? MOCK_ME_EXAMPLE_BY_ROLE[options.allowedRole] : undefined;
  authApi = createAuthApi(api, MOBILE_APPLICATION_BY_ROLE[options.allowedRole], meExample);
  const auth = authApi;

  return {
    api,
    authApi: auth,
    session,

    useSession: (selector) => useStore(session.store, selector),

    useBootstrap() {
      const queryClient = useQueryClient();
      const run = useCallback(() => {
        void session.bootstrap().then((user) => {
          if (user) queryClient.setQueryData(ME_QUERY_KEY, user);
        });
      }, [queryClient]);
      useEffect(run, [run]);
      return run;
    },

    useMe() {
      const signedIn = useStore(session.store, (s) => s.status === 'signedIn');
      return useQuery({ queryKey: ME_QUERY_KEY, queryFn: () => auth.me(), enabled: signedIn });
    },

    useLogin() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: async (credentials: LoginRequest) => {
          try {
            return await session.signIn(credentials);
          } catch (error) {
            if (
              isApiError(error) &&
              error.status === 403 &&
              error.code === 'account_not_allowed_for_application' &&
              session.store.getState().status !== 'signedIn'
            ) {
              // The existing sign-out notice displays role restrictions on both login screens.
              session.store.setState({ status: 'signedOut', reason: 'roleNotAllowed' });
              throw new RoleNotAllowedError(undefined, { cause: error });
            }
            throw error;
          }
        },
        onSuccess: (user) => queryClient.setQueryData(ME_QUERY_KEY, user),
      });
    },

    useRegister() {
      const queryClient = useQueryClient();
      return useMutation({
        gcTime: 0,
        mutationFn: (body: RegisterRequest) => session.register(body),
        onSuccess: (user) => queryClient.setQueryData(ME_QUERY_KEY, user),
      });
    },

    useLogout() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: () => session.signOut(),
        onSettled: () => queryClient.clear(),
      });
    },

    useUpdateProfile() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: (body: UpdateProfileRequest) => auth.updateProfile(body),
        onSuccess: (user) => queryClient.setQueryData(ME_QUERY_KEY, user),
      });
    },

    useChangePassword() {
      return useMutation({
        mutationFn: (body: ChangePasswordRequest) => session.changePassword(body),
      });
    },

    useLocationConsent() {
      const queryClient = useQueryClient();
      return useMutation({
        mutationFn: (value: boolean) => auth.setLocationConsent(value),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY }),
      });
    },
  };
}
