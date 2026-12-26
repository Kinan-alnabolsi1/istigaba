// Foreground unit location (S7 P5a, FR-021, owner Q10). Same pattern as the citizen app's service
// (S3 P0/T8; apps cannot import each other): foreground permission only (D-32: no background
// permission, no foreground service), one fix at a time, no system UI for automatic fixes, and
// coordinates are never logged. A point is returned only when it is a valid WGS-84 point.
import * as Linking from 'expo-linking';
import * as Location from 'expo-location';

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

/** `blocked` = denied and the OS will not ask again; only the device settings can change it. */
export type LocationPermission = 'granted' | 'undetermined' | 'denied' | 'blocked';

/** `blocked` is raised by callers that asked and got a permanent refusal (see LocationPermission). */
export type LocationErrorKind = 'denied' | 'blocked' | 'unavailable' | 'timeout';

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

/** Shows the OS prompt. Only for a fix the user asked for ("Update location now"). */
export async function requestLocationPermission(): Promise<LocationPermission> {
  return toPermission(await Location.requestForegroundPermissionsAsync());
}

/** The app's page in the device settings, for a permission the OS will not ask again. */
export async function openAppSettings(): Promise<void> {
  try {
    await Linking.openSettings();
  } catch {
    // Nothing else to offer; the message on screen already says where to change it.
  }
}

const isValidPoint = (latitude: number, longitude: number): boolean =>
  Number.isFinite(latitude) &&
  Number.isFinite(longitude) &&
  Math.abs(latitude) <= 90 &&
  Math.abs(longitude) <= 180;

export interface PositionOptions {
  /**
   * No system UI: on Android a fix may otherwise open Google's "turn on location accuracy" dialog.
   * Automatic fixes (periodic, after a transition) are silent; the user's own press may show it.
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

/** One fix within 15 s. Never asks for permission itself. */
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
    const { latitude, longitude } = position.coords;
    if (!isValidPoint(latitude, longitude)) throw new LocationError('unavailable');
    return { latitude, longitude };
  } catch (error) {
    throw error instanceof LocationError ? error : new LocationError('unavailable');
  } finally {
    clearTimeout(timer);
  }
}

/** Owner Q10: every 60 s while the app is in the foreground and the unit is on duty. */
export const UNIT_LOCATION_INTERVAL_MS = 60_000;

export interface ForegroundUpdatesOptions {
  /** Sends one point (`PATCH /field/unit {location}`). A rejection skips only that tick. */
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
 * Periodic foreground sender. The caller decides when it may run (signed in, on duty, app active)
 * and calls `start` / `stop`. Each tick reads one silent fix only if the permission is already
 * granted: it never asks for it. A restart waits for the rest of the interval, so moving the app in
 * and out of the foreground never sends a burst. After `stop`, a fix still in progress is dropped.
 */
export function createForegroundUpdates({
  send,
  intervalMs = UNIT_LOCATION_INTERVAL_MS,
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
