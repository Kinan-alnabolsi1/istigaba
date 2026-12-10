// Why a citizen may receive no area alerts (FR-027, D-15; owner Q6). Eligibility needs location
// consent and a recent foreground location, which the existing sender (ForegroundLocationUpdates)
// sends every 60 s only when the OS permission is already granted. This hook only reads that state
// and offers the fixes; it never sends a location itself.
//
// - consent from GET /me (`location_consent`);
// - the OS foreground permission, read on mount, when the screen regains focus and when the app
//   returns to the foreground (the user may have changed it in the device settings);
// - the permission is requested only from `requestPermission()`, i.e. after the callout explained it
//   and the citizen tapped "Allow". Never background permission (D-32).
import { toFormErrors, type Message } from '@istigaba/mobile-auth';
import { focusManager } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';
import { auth } from '../../../lib/api';
import {
  getLocationPermission,
  requestLocationPermission,
  type LocationPermission,
} from '../../../services/location';

export type LocationReadiness =
  /** Consent or permission not known yet: no callout. */
  'unknown' | 'consent_off' | 'permission_needed' | 'permission_blocked' | 'ready';

export function readinessOf(
  consent: boolean | undefined,
  permission: LocationPermission | null,
): LocationReadiness {
  if (consent === undefined) return 'unknown';
  if (!consent) return 'consent_off';
  if (permission === null) return 'unknown';
  if (permission === 'granted') return 'ready';
  return permission === 'blocked' ? 'permission_blocked' : 'permission_needed';
}

export function useLocationReadiness() {
  const me = auth.useMe();
  const consent = auth.useLocationConsent();
  const [permission, setPermission] = useState<LocationPermission | null>(null);
  const [requesting, setRequesting] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const check = useCallback(async () => {
    try {
      const next = await getLocationPermission();
      if (mounted.current) setPermission(next);
    } catch {
      // Unknown: no callout rather than a wrong one.
      if (mounted.current) setPermission(null);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void check();
    }, [check]),
  );

  useEffect(
    () =>
      focusManager.subscribe((focused) => {
        if (focused) void check();
      }),
    [check],
  );

  const requestPermission = useCallback(async () => {
    setRequesting(true);
    try {
      const next = await requestLocationPermission();
      if (mounted.current) setPermission(next);
    } catch {
      await check();
    } finally {
      if (mounted.current) setRequesting(false);
    }
  }, [check]);

  const enableConsent = useCallback(() => consent.mutate(true), [consent]);
  const openSettings = useCallback(() => void Linking.openSettings(), []);

  const consentError: Message | null = consent.error
    ? (toFormErrors(consent.error, 'other').form ?? { key: 'errors:unknown_error' })
    : null;

  return {
    state: readinessOf(me.data?.location_consent, permission),
    enablingConsent: consent.isPending,
    requesting,
    consentError,
    enableConsent,
    requestPermission,
    openSettings,
  };
}
