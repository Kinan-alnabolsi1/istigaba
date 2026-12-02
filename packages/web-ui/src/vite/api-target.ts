// Vite helper: which API a web app talks to (docs/engineering/API_ENVIRONMENTS.md).
//   `vite` (any mode but "mock")  → the real Laravel API in VITE_API_BASE_URL (unchanged default)
//   `vite --mode mock`            → the Prism mock of openapi.yaml in VITE_MOCK_API_BASE_URL
// App code keeps reading import.meta.env.VITE_API_BASE_URL; only its value changes in mock mode.
// Loaded by Node's type stripping from vite.config.ts: type-only imports, no TS-only syntax.
import type { Plugin } from 'vite';

export type ApiTarget = 'mock' | 'api';

/** Vite mode that selects the Prism mock. */
export const MOCK_MODE = 'mock';
/** Address of `pnpm mock:api` (root package.json) when VITE_MOCK_API_BASE_URL is unset. */
export const DEFAULT_MOCK_API_BASE_URL = 'http://127.0.0.1:4010';

export interface ResolvedApiTarget {
  target: ApiTarget;
  /** Empty when the real API is selected but VITE_API_BASE_URL is not configured. */
  baseUrl: string;
}

export function resolveApiTarget(
  mode: string,
  env: Record<string, string | undefined>,
): ResolvedApiTarget {
  if (mode === MOCK_MODE) {
    return { target: 'mock', baseUrl: env.VITE_MOCK_API_BASE_URL || DEFAULT_MOCK_API_BASE_URL };
  }
  return { target: 'api', baseUrl: env.VITE_API_BASE_URL ?? '' };
}

/** Origins for the CSP connect-src (empty for a missing or invalid URL). */
export function apiOrigins({ baseUrl }: ResolvedApiTarget): string[] {
  try {
    return baseUrl ? [new URL(baseUrl).origin] : [];
  } catch {
    return [];
  }
}

/** One line for the dev-server terminal, so the active target is always visible. */
export function describeApiTarget({ target, baseUrl }: ResolvedApiTarget): string {
  const where = baseUrl || '(VITE_API_BASE_URL is not set)';
  return target === 'mock'
    ? `API target: Prism mock ${where}`
    : `API target: real Laravel API ${where}`;
}

/**
 * In mock mode, pins import.meta.env.VITE_API_BASE_URL to the mock URL (so a real URL in .env cannot
 * leak in). In every mode, prints the active target when the dev server starts listening.
 */
export function apiTargetPlugin(resolved: ResolvedApiTarget): Plugin {
  return {
    name: 'istigaba-api-target',
    config() {
      if (resolved.target !== 'mock') return undefined;
      return { define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify(resolved.baseUrl) } };
    },
    configureServer(server) {
      server.httpServer?.once('listening', () => {
        server.config.logger.info(`  ➜  ${describeApiTarget(resolved)}`);
      });
    },
  };
}
