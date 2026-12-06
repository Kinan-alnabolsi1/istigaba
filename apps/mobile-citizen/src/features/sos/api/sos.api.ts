// SOS endpoints (openapi.yaml: getPublicSettings, createSosReport).
import type { Schema } from '@istigaba/api-types';
import { api } from '../../../lib/api';

export type PublicSettings = Schema<'PublicSettings'>;
export type CreateSosRequest = Schema<'CreateSosRequest'>;
export type CitizenReport = Schema<'CitizenReport'>;

export const sosApi = {
  /** `{ sos_cancel_timeout_seconds }` (D-12). Never awaited before a countdown starts (Q2). */
  getPublicSettings(): Promise<PublicSettings> {
    return api.request('get', '/settings/public');
  },

  /**
   * One SOS attempt. The body is rebuilt with `location` only: never `is_anonymous` (FR-009, the
   * server answers 422 even for false), never a type or a description (D-25). The same
   * `idempotencyKey` is passed for a retry of the same attempt (D-10); 201 and 200 (replay) both
   * return the report. Errors reject with the client's normalized ApiError.
   */
  create(body: CreateSosRequest, idempotencyKey: string): Promise<CitizenReport> {
    const sosBody: CreateSosRequest = { location: body.location ?? null };
    return api.request('post', '/me/reports/sos', {
      body: sosBody,
      config: api.withIdempotencyKey({}, idempotencyKey),
    });
  },
};
