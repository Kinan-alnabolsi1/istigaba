// FR-027 foreground location updates. Runs only while the citizen is signed in, has location
// consent and the app is active; the OS permission is checked on every tick and never requested
// here (the report form explains and asks). Stops at once on background, logout or consent revoke
// (D-15), and on 409 `location_consent_required`, which also refetches `/me`. No background
// location (D-32).
import { ME_QUERY_KEY } from '@istigaba/mobile-auth';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { auth } from '../../../lib/api';
import { createForegroundUpdates } from '../../../services/location';
import { isConsentRequired, locationApi } from '../api/location.api';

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

export function useForegroundLocationUpdates(): void {
  const queryClient = useQueryClient();
  const signedIn = auth.useSession((s) => s.status === 'signedIn');
  const me = auth.useMe();
  const consent = signedIn && me.data?.location_consent === true;
  const active = useAppActive();
  const enabled = consent && active;

  const [updates] = useState(() => {
    const controller = createForegroundUpdates({
      send: async (location) => {
        try {
          await locationApi.update(location);
        } catch (error) {
          if (isConsentRequired(error)) {
            controller.stop();
            void queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY });
          }
          throw error;
        }
      },
    });
    return controller;
  });

  useEffect(() => {
    if (!enabled) return;
    updates.start();
    return () => updates.stop();
  }, [enabled, updates]);
}
