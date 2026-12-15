// Periodic unit location (S7 P5a + TB-S7-2, FR-021, owner Q10; apps/mobile-field/CLAUDE.md
// "Location"): every 60 s while the app is in the foreground and the unit is on duty, i.e. the
// availability the server last returned (the read, or a PATCH answer) is not `offline`. While that
// availability is unknown (read pending, failed, or 403 for a rep without a unit) the sender does not
// run: "on duty" is never guessed (D-21).
// Mounted once in the signed-in tab layout, so the read starts there. Stops on background, on
// `offline` and on sign-out; on sign-out the unit state is also forgotten. No background location
// (D-32).
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { createForegroundUpdates } from '../../../services/location';
import { sendUnitLocation, unitKeys, useUnitState } from './useUnit';

function useAppActive(): boolean {
  const [active, setActive] = useState(() => AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) =>
      setActive(state === 'active'),
    );
    return () => subscription.remove();
  }, []);
  return active;
}

export function useUnitLocationUpdates(): void {
  const queryClient = useQueryClient();
  const availability = useUnitState()?.availability;
  const active = useAppActive();
  const onDuty = availability !== undefined && availability !== 'offline';
  const enabled = onDuty && active;

  const [updates] = useState(() =>
    createForegroundUpdates({
      send: async (point) => {
        // A rejection (429 from the server's 10/min limit, network) skips this tick only.
        await sendUnitLocation(queryClient, point);
      },
    }),
  );

  useEffect(() => {
    if (!enabled) return;
    updates.start();
    return () => updates.stop();
  }, [enabled, updates]);

  useEffect(
    () => () => {
      updates.stop();
      queryClient.removeQueries({ queryKey: unitKeys.all });
    },
    [queryClient, updates],
  );
}
