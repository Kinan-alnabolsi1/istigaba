import { describe, expect, it } from 'vitest';
import { resolveApiTarget } from '../src';

const MOCK = 'http://10.0.2.2:4010';
const REAL = 'http://10.0.2.2:8000/api/v1';
const env = (target: string | undefined, apiBaseUrl = REAL, mockBaseUrl = MOCK) => ({
  target,
  apiBaseUrl,
  mockBaseUrl,
});

describe('resolveApiTarget (API_ENVIRONMENTS.md, mobile apps)', () => {
  describe('development builds', () => {
    it('NFR-022 defaults to the Prism mock when no target is set', () => {
      expect(resolveApiTarget(env(undefined), true)).toEqual({ target: 'mock', baseURL: MOCK });
      expect(resolveApiTarget(env(' '), true).target).toBe('mock');
    });

    it('NFR-022 uses the real API URL only for target "api"', () => {
      expect(resolveApiTarget(env('api'), true)).toEqual({ target: 'api', baseURL: REAL });
    });

    it('NFR-022 fails loudly instead of falling back to the other target', () => {
      expect(() => resolveApiTarget(env('mock', REAL, ''), true)).toThrow(
        /EXPO_PUBLIC_MOCK_API_BASE_URL is empty/,
      );
      expect(() => resolveApiTarget(env('api', ''), true)).toThrow(
        /EXPO_PUBLIC_API_BASE_URL is empty/,
      );
    });

    it('NFR-022 rejects an unknown target', () => {
      expect(() => resolveApiTarget(env('prod'), true)).toThrow(/must be "mock" or "api"/);
    });
  });

  describe('non-development builds', () => {
    it('NFR-022 require an explicit "api" target: missing or "mock" fails fast', () => {
      expect(() => resolveApiTarget(env(undefined), false)).toThrow(
        /require EXPO_PUBLIC_API_TARGET=api \(got "unset"\)/,
      );
      expect(() => resolveApiTarget(env('mock'), false)).toThrow(
        /require EXPO_PUBLIC_API_TARGET=api \(got "mock"\)/,
      );
    });

    it('NFR-022 use the real API URL with target "api" and still reject an empty one', () => {
      expect(resolveApiTarget(env('api'), false)).toEqual({ target: 'api', baseURL: REAL });
      expect(() => resolveApiTarget(env('api', ''), false)).toThrow(
        /EXPO_PUBLIC_API_BASE_URL is empty/,
      );
    });
  });
});
