// S5 P1: Idempotency-Key values for SOS come from expo-crypto, because Hermes has no crypto.randomUUID.
import * as Crypto from 'expo-crypto';
import { api } from '../src/lib/api';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function keyOf(config: { headers?: unknown }): unknown {
  return (config.headers as { get: (name: string) => unknown }).get('Idempotency-Key');
}

describe('Idempotency-Key generator', () => {
  it('FR-006 the citizen API client takes Idempotency-Key values from expo-crypto randomUUID (D-10)', () => {
    const spy = jest.spyOn(Crypto, 'randomUUID');

    const first = keyOf(api.withIdempotencyKey({}));
    const second = keyOf(api.withIdempotencyKey({}));

    expect(spy).toHaveBeenCalledTimes(2);
    expect(first).toMatch(UUID_V4);
    expect(second).toMatch(UUID_V4);
    expect(second).not.toBe(first);
    spy.mockRestore();
  });
});
