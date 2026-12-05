// Foreground location only (D-32: no background permission is ever requested). Coordinates are never
// logged. The periodic `PUT /me/location` sender is added in S3 P5.
import * as Location from 'expo-location';

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

/** `blocked` = denied and the OS will not ask again; only the device settings can change it. */
export type LocationPermission = 'granted' | 'undetermined' | 'denied' | 'blocked';

export type LocationErrorKind = 'denied' | 'unavailable' | 'timeout';

export class LocationError extends Error {
  constructor(readonly kind: LocationErrorKind) {
    super(`Location ${kind}`);
    this.name = 'LocationError';
  }
}

const POSITION_TIMEOUT_MS = 15_000;

function toPermission(response: Location.LocationPermissionResponse): LocationPermission {
  if (response.granted) return 'granted';
  if (response.status === 'undetermined') return 'undetermined';
  return response.canAskAgain ? 'denied' : 'blocked';
}

export async function getLocationPermission(): Promise<LocationPermission> {
  return toPermission(await Location.getForegroundPermissionsAsync());
}

export async function requestLocationPermission(): Promise<LocationPermission> {
  return toPermission(await Location.requestForegroundPermissionsAsync());
}

/** One fix with balanced accuracy. Never asks for permission itself: callers explain first. */
export async function getCurrentPosition(): Promise<GeoPoint> {
  if ((await getLocationPermission()) !== 'granted') throw new LocationError('denied');

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new LocationError('timeout')), POSITION_TIMEOUT_MS);
  });
  try {
    const position = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      timeout,
    ]);
    return { latitude: position.coords.latitude, longitude: position.coords.longitude };
  } catch (error) {
    throw error instanceof LocationError ? error : new LocationError('unavailable');
  } finally {
    clearTimeout(timer);
  }
}
