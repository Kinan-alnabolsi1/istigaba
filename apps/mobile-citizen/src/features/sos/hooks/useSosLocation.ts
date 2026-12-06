// Location for the SOS (decision 2, Q7). Uses only the permission the app already has: no prompt,
// no settings dialog. Runs beside the countdown and never delays it. Coordinates are never logged.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getCurrentPosition,
  getLastKnownPosition,
  getLocationPermission,
  isFreshFix,
  type GeoPoint,
  type TimedGeoPoint,
} from '../../../services/location';

export type SosLocationStatus =
  | { kind: 'locating' }
  | { kind: 'found'; point: GeoPoint }
  | { kind: 'off' }
  | { kind: 'unavailable' };

interface Sources {
  permission: 'checking' | 'granted' | 'off';
  live: GeoPoint | null;
  liveFailed: boolean;
  lastKnown: TimedGeoPoint | null;
}

const INITIAL: Sources = { permission: 'checking', live: null, liveFailed: false, lastKnown: null };

function pick(sources: Sources, now: number): GeoPoint | null {
  if (sources.live) return sources.live;
  const cached = sources.lastKnown;
  return cached && isFreshFix(cached, now)
    ? { latitude: cached.latitude, longitude: cached.longitude }
    : null;
}

export interface SosLocation {
  /** What the panel shows at `now` (re-read on every render; the countdown re-renders each second). */
  status(now: number): SosLocationStatus;
  /** The point to send at `now`: the live fix, else a cached fix strictly younger than 2 minutes. */
  resolve(now: number): GeoPoint | null;
}

export function useSosLocation(): SosLocation {
  const [sources, setSources] = useState<Sources>(INITIAL);
  // The send reads the latest sources synchronously, without waiting for a render.
  const latest = useRef<Sources>(INITIAL);

  useEffect(() => {
    let alive = true;
    const update = (patch: Partial<Sources>) => {
      if (!alive) return;
      latest.current = { ...latest.current, ...patch };
      setSources(latest.current);
    };
    void (async () => {
      const permission = await getLocationPermission().catch(() => 'denied' as const);
      if (permission !== 'granted') {
        update({ permission: 'off' });
        return;
      }
      update({ permission: 'granted' });
      void getLastKnownPosition().then((lastKnown) => update({ lastKnown }));
      getCurrentPosition({ silent: true }).then(
        (live) => update({ live }),
        () => update({ liveFailed: true }),
      );
    })();
    return () => {
      alive = false;
    };
  }, []);

  const status = useCallback(
    (now: number): SosLocationStatus => {
      if (sources.permission === 'off') return { kind: 'off' };
      if (sources.live) return { kind: 'found', point: sources.live };
      if (sources.permission === 'checking' || !sources.liveFailed) return { kind: 'locating' };
      const point = pick(sources, now);
      return point ? { kind: 'found', point } : { kind: 'unavailable' };
    },
    [sources],
  );

  const resolve = useCallback((now: number) => pick(latest.current, now), []);

  return { status, resolve };
}
