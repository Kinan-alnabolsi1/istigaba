import type { Schema } from '@istigaba/api-types';

export type TokenPair = Schema<'TokenPair'>;
export type CurrentUser = Schema<'CurrentUser'>;
export type RoleName = Schema<'RoleName'>;
export type LoginRequest = Schema<'LoginRequest'>;
export type RegisterRequest = Schema<'RegisterRequest'>;
export type UpdateProfileRequest = Schema<'UpdateProfileRequest'>;
export type ChangePasswordRequest = Schema<'ChangePasswordRequest'>;

/**
 * Device secure storage, injected by the app from its `src/services/secure-store.ts`.
 * Only the refresh token is ever stored; the access token stays in memory.
 */
export interface SecureStorage {
  get(key: 'refresh_token'): Promise<string | null>;
  set(key: 'refresh_token', value: string): Promise<void>;
  remove(key: 'refresh_token'): Promise<void>;
}

/** Identity operations of the contract (docs/api/openapi.yaml), one method each. */
export interface AuthApi {
  login(body: LoginRequest): Promise<TokenPair>;
  register(body: RegisterRequest): Promise<CurrentUser>;
  refresh(refreshToken: string): Promise<TokenPair>;
  logout(refreshToken: string): Promise<void>;
  me(): Promise<CurrentUser>;
  updateProfile(body: UpdateProfileRequest): Promise<CurrentUser>;
  changePassword(body: ChangePasswordRequest): Promise<TokenPair>;
  setLocationConsent(value: boolean): Promise<void>;
}

/** A user-facing message: an i18n key (with params) or server text that is already localized. */
export type Message = { key: string; params?: Record<string, string | number> } | { text: string };

/** Translator signature used by the schema factories (i18next's `t` fits). */
export type Translate = (key: string, params?: Record<string, string | number>) => string;
