// createMobileAuth wiring: options that are passed straight to the shared API client.
import { describe, expect, it } from 'vitest';
import { createMobileAuth } from '../src';
import { memoryStorage } from './fakes';

function make(generateId?: () => string) {
  return createMobileAuth({
    baseURL: 'http://127.0.0.1:1',
    storage: memoryStorage(),
    getLanguage: () => 'ar',
    allowedRole: 'Citizen',
    ...(generateId ? { generateId } : {}),
  });
}

function idempotencyKeyOf(config: { headers?: unknown }): unknown {
  const headers = config.headers as { get?: (name: string) => unknown } | undefined;
  return headers?.get?.('Idempotency-Key');
}

describe('createMobileAuth', () => {
  it('FR-006 passes generateId to the API client, so Idempotency-Key values come from the app (D-10)', () => {
    let n = 0;
    const auth = make(() => `00000000-0000-4000-8000-00000000000${++n}`);

    expect(idempotencyKeyOf(auth.api.withIdempotencyKey({}))).toBe(
      '00000000-0000-4000-8000-000000000001',
    );
    expect(idempotencyKeyOf(auth.api.withIdempotencyKey({}))).toBe(
      '00000000-0000-4000-8000-000000000002',
    );
  });

  it('FR-006 a key passed for a retry is kept as it is (D-10)', () => {
    const auth = make(() => 'never-used');
    const key = '11111111-1111-4111-8111-111111111111';

    expect(idempotencyKeyOf(auth.api.withIdempotencyKey({}, key))).toBe(key);
  });
});
