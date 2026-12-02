import { describe, expect, it } from 'vitest';
import {
  API_ERROR_CODES,
  CLIENT_ERROR_CODES,
  CONTRACT_ERROR_CODES,
  STATE_TRANSITION_ERROR_CODES,
  isApiErrorCode,
} from '../src';

describe('api error code catalog', () => {
  it('is the union of contract, state-transition and client codes without duplicates', () => {
    const all = [...CONTRACT_ERROR_CODES, ...STATE_TRANSITION_ERROR_CODES, ...CLIENT_ERROR_CODES];
    expect([...API_ERROR_CODES]).toEqual(all);
    expect(new Set(API_ERROR_CODES).size).toBe(API_ERROR_CODES.length);
  });

  it('codes are lowercase snake_case', () => {
    for (const code of API_ERROR_CODES) expect(code).toMatch(/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/);
  });

  it('isApiErrorCode accepts catalogued codes only', () => {
    expect(isApiErrorCode('report_closed')).toBe(true);
    expect(isApiErrorCode('network_error')).toBe(true);
    expect(isApiErrorCode('wrong_app_role')).toBe(false);
    expect(isApiErrorCode('toString')).toBe(false);
    expect(isApiErrorCode(42)).toBe(false);
  });
});
