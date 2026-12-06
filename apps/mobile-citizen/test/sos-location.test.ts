// S5 P2 (T4, Q7 (b)): the last-known position used by the SOS when no live fix is available.
// Accepted only when it is strictly younger than 2 minutes; never asks for permission.
import * as Location from 'expo-location';
import { getLastKnownPosition, isFreshFix, LAST_KNOWN_MAX_AGE_MS } from '../src/services/location';

const permission = (status: string, canAskAgain = true) =>
  ({ status, granted: status === 'granted', canAskAgain, expires: 'never' }) as never;

const NOW = 1_800_000_000_000;
const fixAt = (timestamp: number, latitude = 33.5024, longitude = 36.2493) =>
  ({ coords: { latitude, longitude, accuracy: 20 }, timestamp }) as never;

beforeEach(() => {
  jest.useRealTimers();
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
  jest.mocked(Location.requestForegroundPermissionsAsync).mockClear();
  jest.mocked(Location.getLastKnownPositionAsync).mockReset();
});

describe('FR-006 last-known position freshness (Q7)', () => {
  it('FR-006 the limit is 2 minutes', () => {
    expect(LAST_KNOWN_MAX_AGE_MS).toBe(120_000);
  });

  it.each([
    ['0 s', 0, true],
    ['1 min', 60_000, true],
    ['1 min 59 s', 119_000, true],
    ['1 min 59.999 s', 119_999, true],
    ['exactly 2 min', 120_000, false],
    ['3 min', 180_000, false],
  ])('FR-006 a fix %s old is fresh: %p', (_label, age, fresh) => {
    expect(isFreshFix({ latitude: 1, longitude: 2, timestamp: NOW - age }, NOW)).toBe(fresh);
  });

  it('FR-006 a fix with an invalid timestamp or one far in the future is never fresh', () => {
    const point = { latitude: 1, longitude: 2 };
    expect(isFreshFix({ ...point, timestamp: Number.NaN }, NOW)).toBe(false);
    expect(isFreshFix({ ...point, timestamp: NOW + 10 * 60_000 }, NOW)).toBe(false);
  });
});

describe('FR-006 getLastKnownPosition (Q7)', () => {
  it('FR-006 returns the cached fix with its timestamp, asking the OS for at most 2 minutes old', async () => {
    jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(fixAt(NOW - 60_000));
    await expect(getLastKnownPosition()).resolves.toEqual({
      latitude: 33.5024,
      longitude: 36.2493,
      timestamp: NOW - 60_000,
    });
    expect(Location.getLastKnownPositionAsync).toHaveBeenCalledWith({ maxAge: 120_000 });
  });

  it('FR-006 returns null when the device has no cached fix', async () => {
    jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(null);
    await expect(getLastKnownPosition()).resolves.toBeNull();
  });

  it('FR-006 returns null when the OS call fails', async () => {
    jest.mocked(Location.getLastKnownPositionAsync).mockRejectedValue(new Error('boom'));
    await expect(getLastKnownPosition()).resolves.toBeNull();
  });

  it('FR-006 returns null for malformed coordinates or timestamp', async () => {
    jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(fixAt(NOW, 120, 36));
    await expect(getLastKnownPosition()).resolves.toBeNull();
    jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(fixAt(NOW, Number.NaN, 36));
    await expect(getLastKnownPosition()).resolves.toBeNull();
    jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue(fixAt(Number.NaN));
    await expect(getLastKnownPosition()).resolves.toBeNull();
  });

  it('FR-006 without the permission it returns null and never prompts (decision 2)', async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('denied'));
    await expect(getLastKnownPosition()).resolves.toBeNull();
    expect(Location.getLastKnownPositionAsync).not.toHaveBeenCalled();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });
});
