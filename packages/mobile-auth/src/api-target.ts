// Explicit API target selection for the mobile apps (docs/engineering/API_ENVIRONMENTS.md "Mobile apps").
// The developer picks the target with the start script (start:mock / start:api), which sets
// EXPO_PUBLIC_API_TARGET. The chosen URL must be configured: an empty one throws instead of falling back
// to the other target, so a mock session can never reach the real API by accident (and vice versa).
// Only development builds may default to (or use) the Prism mock; any other build must say "api".

export type ApiTarget = 'mock' | 'api';

/** Raw values of EXPO_PUBLIC_API_TARGET, EXPO_PUBLIC_API_BASE_URL and EXPO_PUBLIC_MOCK_API_BASE_URL. */
export interface ApiTargetEnv {
  target: string | undefined;
  apiBaseUrl: string | undefined;
  mockBaseUrl: string | undefined;
}

export interface ResolvedApiTarget {
  target: ApiTarget;
  baseURL: string;
}

/** Default target of development builds (plain `expo start`). Non-development builds have none. */
export const DEFAULT_DEV_API_TARGET: ApiTarget = 'mock';

/** `isDev` is the app's `__DEV__`, passed in so the rule is testable outside React Native. */
export function resolveApiTarget(env: ApiTargetEnv, isDev: boolean): ResolvedApiTarget {
  const given = env.target?.trim() ?? '';
  if (!isDev && given !== 'api') {
    throw new Error(
      `Non-development builds require EXPO_PUBLIC_API_TARGET=api (got "${given || 'unset'}"); ` +
        'the Prism mock is for development only.',
    );
  }
  const raw = given || DEFAULT_DEV_API_TARGET;
  if (raw !== 'mock' && raw !== 'api') {
    throw new Error(`EXPO_PUBLIC_API_TARGET must be "mock" or "api", got "${raw}".`);
  }
  const variable = raw === 'api' ? 'EXPO_PUBLIC_API_BASE_URL' : 'EXPO_PUBLIC_MOCK_API_BASE_URL';
  const baseURL = (raw === 'api' ? env.apiBaseUrl : env.mockBaseUrl)?.trim() ?? '';
  if (!baseURL) {
    throw new Error(
      `API target "${raw}" selected but ${variable} is empty. Set it in the app's .env ` +
        '(see .env.example); the other target is never used as a fallback.',
    );
  }
  return { target: raw, baseURL };
}
