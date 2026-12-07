import { useUnitLocationUpdates } from '../hooks/useUnitLocationUpdates';

/** Renders nothing; keeps the periodic unit location sender alive while the signed-in tabs are mounted. */
export function UnitLocationUpdates() {
  useUnitLocationUpdates();
  return null;
}
