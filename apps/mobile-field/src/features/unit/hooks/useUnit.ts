// The representative's own unit: availability and location (S7 P5a, FR-021, owner Q9/Q10).
//
// S7-G1 (open): the contract has no field-audience read of the unit, so this app never fetches the
// unit's state. The cache entry `['unit','self']` has no query function (`skipToken`): it only ever
// holds a 200 FieldUnit that the server returned to a PATCH sent in this session. Until then it is
// empty and the screen preselects nothing (Q9). It lives in memory only and is removed on sign-out.
//
// Availability and location are separate PATCH calls (the contract does not tie them; D-21: no
// automatic availability). The screen shows a value only after the server confirms it: no optimistic
// update, no retry, no queue.
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import {
  getCurrentPosition,
  getLocationPermission,
  LocationError,
  requestLocationPermission,
  type GeoPoint,
} from '../../../services/location';
import { unitApi, type FieldUnit, type UnitAvailability } from '../api/unit.api';

export const unitKeys = {
  all: ['unit'] as const,
  self: ['unit', 'self'] as const,
};

// Answers can come back out of order (a periodic location send and an availability change in flight
// together). Each request takes a ticket when it is sent; an answer older than the last one applied is
// dropped, so an earlier "busy" never replaces a later "offline".
let issued = 0;
let applied = 0;

async function patchUnit(
  queryClient: QueryClient,
  body: { availability: UnitAvailability } | { location: GeoPoint },
): Promise<FieldUnit> {
  issued += 1;
  const ticket = issued;
  const unit = await unitApi.update(body);
  if (ticket > applied) {
    applied = ticket;
    queryClient.setQueryData<FieldUnit>(unitKeys.self, unit);
  }
  return unit;
}

/** Sends one point. Rejects on failure (the caller decides whether that is shown or skipped). */
export function sendUnitLocation(queryClient: QueryClient, point: GeoPoint): Promise<FieldUnit> {
  return patchUnit(queryClient, { location: point });
}

/**
 * The unit as the server last returned it in this session, or undefined (S7-G1: never fetched,
 * never guessed).
 */
export function useUnitState(): FieldUnit | undefined {
  return useQuery<FieldUnit>({
    queryKey: unitKeys.self,
    queryFn: skipToken,
    staleTime: Infinity,
    gcTime: Infinity,
  }).data;
}

export function useSetAvailability() {
  const queryClient = useQueryClient();
  const current = useUnitState()?.availability;
  // Blocks a second press before React re-renders the cards as locked.
  const inFlight = useRef(false);

  const mutation = useMutation<FieldUnit, unknown, UnitAvailability>({
    mutationFn: (availability) => patchUnit(queryClient, { availability }),
    retry: false,
  });

  const { mutate } = mutation;
  const set = useCallback(
    (availability: UnitAvailability) => {
      if (inFlight.current || availability === current) return;
      inFlight.current = true;
      mutate(availability, {
        onSettled: () => {
          inFlight.current = false;
        },
      });
    },
    [mutate, current],
  );

  return {
    set,
    /** The availability being sent, while the server has not answered. */
    pending: mutation.isPending ? mutation.variables : undefined,
    error: mutation.isError ? mutation.error : null,
  };
}

export type LocationPhase = 'idle' | 'locating' | 'sending';

/**
 * "Update location now": permission (asked here, because the user pressed the button), one fix,
 * one PATCH {location}. The point counts as sent only when the server answers 200.
 */
export function useUpdateLocationNow() {
  const queryClient = useQueryClient();
  const [phase, setPhase] = useState<LocationPhase>('idle');
  const inFlight = useRef(false);

  const mutation = useMutation<FieldUnit, unknown, void>({
    mutationFn: async () => {
      setPhase('locating');
      let permission = await getLocationPermission();
      if (permission !== 'granted') permission = await requestLocationPermission();
      if (permission === 'blocked') throw new LocationError('blocked');
      if (permission !== 'granted') throw new LocationError('denied');
      const point = await getCurrentPosition();
      setPhase('sending');
      return sendUnitLocation(queryClient, point);
    },
    retry: false,
    onSettled: () => setPhase('idle'),
  });

  const { mutate } = mutation;
  const run = useCallback(() => {
    if (inFlight.current) return;
    inFlight.current = true;
    mutate(undefined, {
      onSettled: () => {
        inFlight.current = false;
      },
    });
  }, [mutate]);

  return { run, phase, error: mutation.isError ? mutation.error : null };
}

/**
 * One silent send after a confirmed mission transition (plan P3/P5a, Q10). Only with a permission that
 * is already granted (never asks, never opens a system dialog); any failure is dropped silently and
 * never touches the transition's own result.
 */
export function useSendUnitLocation(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void (async () => {
      try {
        const point = await getCurrentPosition({ silent: true });
        await sendUnitLocation(queryClient, point);
      } catch {
        // Skipped: no permission, no fix, 429 or network. Coordinates are never logged.
      }
    })();
  }, [queryClient]);
}
