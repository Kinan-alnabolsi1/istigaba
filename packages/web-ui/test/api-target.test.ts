import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MOCK_API_BASE_URL,
  apiOrigins,
  describeApiTarget,
  resolveApiTarget,
} from '../src/vite/api-target';

const env = {
  VITE_API_BASE_URL: 'http://127.0.0.1:8000/api/v1',
  VITE_MOCK_API_BASE_URL: 'http://127.0.0.1:4011',
};

describe('web API target (Prism mock vs real Laravel API)', () => {
  it('uses the real API in every mode except "mock"', () => {
    for (const mode of ['development', 'production', 'test']) {
      expect(resolveApiTarget(mode, env)).toEqual({
        target: 'api',
        baseUrl: env.VITE_API_BASE_URL,
      });
    }
  });

  it('uses the mock URL in mock mode, never the real one', () => {
    expect(resolveApiTarget('mock', env)).toEqual({
      target: 'mock',
      baseUrl: 'http://127.0.0.1:4011',
    });
    expect(resolveApiTarget('mock', { VITE_API_BASE_URL: env.VITE_API_BASE_URL })).toEqual({
      target: 'mock',
      baseUrl: DEFAULT_MOCK_API_BASE_URL,
    });
  });

  it('derives CSP origins and tolerates a missing or invalid URL', () => {
    expect(apiOrigins(resolveApiTarget('development', env))).toEqual(['http://127.0.0.1:8000']);
    expect(apiOrigins({ target: 'api', baseUrl: '' })).toEqual([]);
    expect(apiOrigins({ target: 'api', baseUrl: 'not a url' })).toEqual([]);
  });

  it('names the active target for the terminal', () => {
    expect(describeApiTarget(resolveApiTarget('mock', env))).toBe(
      'API target: Prism mock http://127.0.0.1:4011',
    );
    expect(describeApiTarget({ target: 'api', baseUrl: '' })).toContain(
      'VITE_API_BASE_URL is not set',
    );
  });
});
