// Mounted once at the root, next to AuthGate: renders nothing and keeps the FR-027 foreground
// location updates running while they are allowed (see useForegroundLocationUpdates).
import { useForegroundLocationUpdates } from '../hooks/useForegroundLocationUpdates';

export function ForegroundLocationUpdates() {
  useForegroundLocationUpdates();
  return null;
}
