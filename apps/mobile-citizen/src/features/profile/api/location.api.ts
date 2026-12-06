// The citizen's last known location (openapi.yaml: updateMyLocation, FR-012 / FR-027). Write-only:
// no endpoint returns it to the citizen or to any other role.
import { isApiError } from '@istigaba/api-client';
import type { Schema } from '@istigaba/api-types';
import { api } from '../../../lib/api';

export type GeoPoint = Schema<'GeoPoint'>;

export const locationApi = {
  /** 204 on success; 409 `location_consent_required` while consent is off. */
  async update(location: GeoPoint): Promise<void> {
    await api.request('put', '/me/location', { body: { location } });
  },
};

export function isConsentRequired(error: unknown): boolean {
  return isApiError(error) && error.status === 409 && error.code === 'location_consent_required';
}
