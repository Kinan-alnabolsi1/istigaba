// Foreground location only (D-32: no background permission is ever requested). Coordinates are never
// logged. One-shot fixes for the report form (S3 T3) and the periodic foreground sender (S3 T8).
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

export interface PositionOptions {
  /**
   * No system UI at all: on Android a fix normally opens Google's "turn on location accuracy"
   * dialog when the device settings are not satisfied. The periodic sender must never do that;
   * the one-shot fix the user starts from the report form may.
   */
  silent?: boolean;
}

/** How long a balanced fix may take before GPS is asked too (inside the 15 s limit). */
const BALANCED_HEAD_START_MS = 5_000;

/**
 * A balanced fix, or a GPS one when the balanced one fails or is slow. With Google's "Location
 * Accuracy" switched off, Android leaves a balanced request waiting and never tries GPS, so the user
 * would silently have no location. The first fix wins; it fails only when both do. The GPS attempt
 * never opens the settings dialog: the balanced one already could.
 */
async function readPosition(silent: boolean): Promise<Location.LocationObject> {
  const readGps = async () =>
    Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
      mayShowUserSettingsDialog: false,
    });
  const balanced = Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
    ...(silent ? { mayShowUserSettingsDialog: false } : {}),
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const headStart = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), BALANCED_HEAD_START_MS);
  });
  try {
    const first = await Promise.race([balanced, headStart]);
    if (first) return first;
  } catch {
    return readGps();
  } finally {
    clearTimeout(timer);
  }
  const gps = readGps();
  return Promise.race([balanced.catch(() => gps), gps.catch(() => balanced)]);
}

/** One fix within 15 s. Never asks for permission itself: callers explain first. */
export async function getCurrentPosition({
  silent = false,
}: PositionOptions = {}): Promise<GeoPoint> {
  if ((await getLocationPermission()) !== 'granted') throw new LocationError('denied');

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new LocationError('timeout')), POSITION_TIMEOUT_MS);
  });
  try {
    const position = await Promise.race([readPosition(silent), timeout]);
    return { latitude: position.coords.latitude, longitude: position.coords.longitude };
  } catch (error) {
    throw error instanceof LocationError ? error : new LocationError('unavailable');
  } finally {
    clearTimeout(timer);
  }
}

/** A fix with the time it was taken (ms since epoch, as the OS reports it). */
export interface TimedGeoPoint extends GeoPoint {
  timestamp: number;
}

/** S5 Q7: a cached fix may stand in for a live one only while it is younger than 2 minutes. */
export const LAST_KNOWN_MAX_AGE_MS = 2 * 60_000;

/**
 * Strictly younger than `maxAgeMs` at `now`. A timestamp that is not a number, or that lies as far
 * in the future as the limit (a wrong device clock), is never fresh.
 */
export function isFreshFix(
  fix: TimedGeoPoint,
  now: number,
  maxAgeMs: number = LAST_KNOWN_MAX_AGE_MS,
): boolean {
  const age = now - fix.timestamp;
  return Number.isFinite(age) && age < maxAgeMs && age > -maxAgeMs;
}

const isValidPoint = (latitude: number, longitude: number): boolean =>
  Number.isFinite(latitude) &&
  Number.isFinite(longitude) &&
  Math.abs(latitude) <= 90 &&
  Math.abs(longitude) <= 180;

/**
 * The device's cached fix (no GPS work, no system UI), or null when there is none, it is malformed,
 * the call fails or the permission is not already granted. Never asks for permission. The caller
 * still checks the age with `isFreshFix` at the moment it uses the point.
 */
export async function getLastKnownPosition(): Promise<TimedGeoPoint | null> {
  try {
    if ((await getLocationPermission()) !== 'granted') return null;
    const position = await Location.getLastKnownPositionAsync({ maxAge: LAST_KNOWN_MAX_AGE_MS });
    if (!position) return null;
    const { latitude, longitude } = position.coords;
    if (!isValidPoint(latitude, longitude) || !Number.isFinite(position.timestamp)) return null;
    return { latitude, longitude, timestamp: position.timestamp };
  } catch {
    return null;
  }
}

/** FR-027: a citizen's location is sent every 60 s while the app is open (root CLAUDE.md §4). */
export const LOCATION_UPDATE_INTERVAL_MS = 60_000;

export interface ForegroundUpdatesOptions {
  /** Sends one point (`PUT /me/location`). A rejection skips only that tick. */
  send: (point: GeoPoint) => Promise<void>;
  intervalMs?: number;
  now?: () => number;
}

export interface ForegroundUpdates {
  start(): void;
  stop(): void;
  readonly running: boolean;
}

/**
 * Periodic foreground sender. The caller decides when it may run (signed in, consent on, app
 * active) and calls `start` / `stop`. Each tick reads one fix only if the OS permission is already
 * granted: it never asks for it and never opens the location settings dialog. A restart waits for the rest of the interval, so moving the app in
 * and out of the foreground never sends a burst. After `stop`, a fix still in progress is dropped.
 */
export function createForegroundUpdates({
  send,
  intervalMs = LOCATION_UPDATE_INTERVAL_MS,
  now = () => Date.now(),
}: ForegroundUpdatesOptions): ForegroundUpdates {
  let running = false;
  let run = 0;
  let lastTickAt: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const schedule = (delay: number, id: number) => {
    timer = setTimeout(() => void tick(id), delay);
  };

  async function tick(id: number): Promise<void> {
    lastTickAt = now();
    try {
      const point = await getCurrentPosition({ silent: true });
      if (id === run) await send(point);
    } catch {
      // Skipped: no permission, no fix, 429 or network. Nothing is logged (coordinates never are).
    }
    if (id === run) schedule(intervalMs, id);
  }

  return {
    start() {
      if (running) return;
      running = true;
      run += 1;
      const wait = lastTickAt === null ? 0 : Math.max(0, intervalMs - (now() - lastTickAt));
      schedule(wait, run);
    },
    stop() {
      if (!running) return;
      running = false;
      run += 1;
      clearTimeout(timer);
      timer = undefined;
    },
    get running() {
      return running;
    },
  };
}
