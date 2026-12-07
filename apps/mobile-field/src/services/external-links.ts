// Opening other apps (S7 P2, owner Q3/Q4): the system maps app for "Directions" and the system
// player/viewer for video and audio attachments. Uses expo-linking (already installed); no map is
// drawn in the app until a dev build with MapLibre. Only the incident coordinates or a signed
// attachment URL are passed; nothing about the reporter.
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

export interface Point {
  latitude: number;
  longitude: number;
}

/** `geo:` on Android (any maps app), Apple Maps `maps:` with a destination on iOS. */
export function directionsUrl(point: Point, os: string = Platform.OS): string {
  const coords = `${point.latitude},${point.longitude}`;
  return os === 'ios' ? `maps:?daddr=${coords}` : `geo:${coords}?q=${coords}`;
}

/** Resolves false when no app can open the link (the caller shows a localized message). */
async function open(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

export function openDirections(point: Point): Promise<boolean> {
  return open(directionsUrl(point));
}

export function openExternalUrl(url: string): Promise<boolean> {
  return open(url);
}
