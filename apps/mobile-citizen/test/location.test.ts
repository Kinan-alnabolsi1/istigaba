// services/location (S3 T3): foreground permission and a one-shot position with typed errors.
import * as Location from 'expo-location';
import {
  getCurrentPosition,
  getLocationPermission,
  LocationError,
  requestLocationPermission,
} from '../src/services/location';

const permission = (status: string, canAskAgain = true) =>
  ({ status, granted: status === 'granted', canAskAgain, expires: 'never' }) as never;

beforeEach(() => {
  jest.useRealTimers();
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
  jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue(permission('granted'));
  jest.mocked(Location.getCurrentPositionAsync).mockResolvedValue({
    coords: { latitude: 33.5138, longitude: 36.2765 },
    timestamp: 0,
  } as never);
});

describe('FR-007 location service', () => {
  it('FR-007 maps the OS permission to granted, undetermined, denied or blocked', async () => {
    expect(await getLocationPermission()).toBe('granted');
    jest
      .mocked(Location.getForegroundPermissionsAsync)
      .mockResolvedValue(permission('undetermined'));
    expect(await getLocationPermission()).toBe('undetermined');
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('denied'));
    expect(await getLocationPermission()).toBe('denied');
    jest
      .mocked(Location.getForegroundPermissionsAsync)
      .mockResolvedValue(permission('denied', false));
    expect(await getLocationPermission()).toBe('blocked');
  });

  it('FR-007 asks for foreground permission only', async () => {
    jest
      .mocked(Location.requestForegroundPermissionsAsync)
      .mockResolvedValue(permission('denied', false));
    expect(await requestLocationPermission()).toBe('blocked');
    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalled();
  });

  it('FR-007 returns the current point as a GeoPoint', async () => {
    await expect(getCurrentPosition()).resolves.toEqual({ latitude: 33.5138, longitude: 36.2765 });
    expect(Location.getCurrentPositionAsync).toHaveBeenCalledWith({
      accuracy: Location.Accuracy.Balanced,
    });
  });

  it('FR-006 FR-007 FR-027 falls back to GPS, without system UI, when there is no balanced fix', async () => {
    jest.mocked(Location.getCurrentPositionAsync).mockClear();
    jest
      .mocked(Location.getCurrentPositionAsync)
      .mockRejectedValueOnce(new Error('Current location is unavailable'));
    await expect(getCurrentPosition({ silent: true })).resolves.toEqual({
      latitude: 33.5138,
      longitude: 36.2765,
    });
    expect(jest.mocked(Location.getCurrentPositionAsync).mock.calls).toEqual([
      [{ accuracy: Location.Accuracy.Balanced, mayShowUserSettingsDialog: false }],
      [{ accuracy: Location.Accuracy.High, mayShowUserSettingsDialog: false }],
    ]);
  });

  it('FR-006 FR-007 FR-027 asks GPS after 5 seconds when the balanced fix never comes (Location Accuracy off)', async () => {
    jest.useFakeTimers();
    jest.mocked(Location.getCurrentPositionAsync).mockClear();
    jest.mocked(Location.getCurrentPositionAsync).mockReturnValueOnce(new Promise(() => {}));
    const result = getCurrentPosition({ silent: true });
    await jest.advanceTimersByTimeAsync(4_999);
    expect(Location.getCurrentPositionAsync).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toEqual({ latitude: 33.5138, longitude: 36.2765 });
    expect(Location.getCurrentPositionAsync).toHaveBeenLastCalledWith({
      accuracy: Location.Accuracy.High,
      mayShowUserSettingsDialog: false,
    });
  });

  it('FR-007 fails with "denied" when permission is not granted, without reading the position', async () => {
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue(permission('denied'));
    jest.mocked(Location.getCurrentPositionAsync).mockClear();
    await expect(getCurrentPosition()).rejects.toMatchObject({ kind: 'denied' });
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  it('FR-007 fails with "unavailable" when the device cannot get a fix', async () => {
    jest.mocked(Location.getCurrentPositionAsync).mockRejectedValue(new Error('no provider'));
    const error = await getCurrentPosition().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LocationError);
    expect(error).toMatchObject({ kind: 'unavailable' });
  });

  it('FR-007 fails with "timeout" after 15 seconds', async () => {
    jest.useFakeTimers();
    jest.mocked(Location.getCurrentPositionAsync).mockReturnValue(new Promise(() => {}));
    const result = getCurrentPosition().catch((e: unknown) => e);
    await jest.advanceTimersByTimeAsync(15_000);
    expect(await result).toMatchObject({ kind: 'timeout' });
  });
});
