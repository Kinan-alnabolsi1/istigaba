// Device point sent with `confirmAiDraft.location` (FR-017; design 11 "Your device location is
// attached on confirmation"). Foreground only, through services/location. The screen never opens the
// system prompt by itself: with permission already granted it takes one fix; otherwise the citizen
// may attach it (explanation first, as the manual form does), or confirm without it.
// The point lives in component state only (never a store, never storage, never logged).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking } from 'react-native';
import {
  getCurrentPosition,
  getLocationPermission,
  requestLocationPermission,
  type GeoPoint,
} from '../../../services/location';

export type DeviceLocation =
  | { kind: 'checking' }
  | { kind: 'locating' }
  | { kind: 'found'; point: GeoPoint }
  | { kind: 'off' };

export function useDeviceLocation() {
  const { t } = useTranslation();
  const [state, setState] = useState<DeviceLocation>({ kind: 'checking' });
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  const set = useCallback((next: DeviceLocation) => {
    if (mounted.current) setState(next);
  }, []);

  const locate = useCallback(async () => {
    set({ kind: 'locating' });
    try {
      set({ kind: 'found', point: await getCurrentPosition() });
    } catch {
      set({ kind: 'off' });
    }
  }, [set]);

  useEffect(() => {
    void getLocationPermission().then(
      (permission) => (permission === 'granted' ? locate() : set({ kind: 'off' })),
      () => set({ kind: 'off' }),
    );
  }, [locate, set]);

  /** "Attach my location": explanation, then the system prompt; blocked → the device settings. */
  const attach = useCallback(async () => {
    const permission = await getLocationPermission();
    if (permission === 'granted') return locate();
    if (permission === 'blocked') return void Linking.openSettings();
    const proceed = await new Promise<boolean>((resolve) => {
      Alert.alert(t('mobile:permissions.location.title'), t('mobile:permissions.location.body'), [
        { text: t('mobile:permissions.notNow'), style: 'cancel', onPress: () => resolve(false) },
        { text: t('mobile:permissions.continue'), onPress: () => resolve(true) },
      ]);
    });
    if (!proceed) return undefined;
    if ((await requestLocationPermission()) === 'granted') return locate();
    set({ kind: 'off' });
    return undefined;
  }, [locate, set, t]);

  // Drop only this draft's point. Reattaching requires a tap and a fresh fix.
  const remove = useCallback(() => set({ kind: 'off' }), [set]);

  return { state, point: state.kind === 'found' ? state.point : null, attach, remove };
}
