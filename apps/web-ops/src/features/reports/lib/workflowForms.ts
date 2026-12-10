// Form rules for the S6 edit and close dialogs (FR-024, FR-028), mirroring the contract bounds. Pure
// functions: the server re-validates everything (422) and remains the authority.
import type { ReportDetail, ReportUpdate, Severity } from '../api/reports.api';

export const MAX_DESCRIPTION = 4000;
export const MAX_LOCATION_TEXT = 255;
export const MAX_AREA = 100;
export const MAX_CLOSE_REASON = 1000;

/** Code points, as the server counts (`max:` on strings). */
export function charCount(value: string): number {
  return [...value].length;
}

export interface EditValues {
  reportTypeId: string;
  area: string;
  severity: '' | Severity;
  description: string;
  locationText: string;
  latitude: string;
  longitude: string;
}

export type EditField = keyof EditValues | 'form';

/** i18n key (under `web:ops.edit.`) per invalid field. */
export type EditErrors = Partial<Record<EditField, string>>;

export function editValuesOf(r: ReportDetail): EditValues {
  return {
    reportTypeId: String(r.report_type.id),
    area: r.administrative_area ?? '',
    severity: r.severity ?? '',
    description: r.description ?? '',
    locationText: r.location_text ?? '',
    latitude: r.location ? String(r.location.latitude) : '',
    longitude: r.location ? String(r.location.longitude) : '',
  };
}

function coordinate(value: string, limit: number): number | null {
  const trimmed = value.trim();
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return Math.abs(n) <= limit ? n : null;
}

/**
 * The PATCH body with only the fields that changed, or the errors. Empty texts clear the field (S6-D12);
 * a location cannot be removed, only replaced (the contract's GeoPoint is not nullable).
 */
export function buildUpdate(
  initial: EditValues,
  values: EditValues,
): { body: ReportUpdate; errors: EditErrors } {
  const errors: EditErrors = {};
  const body: ReportUpdate = {};

  if (values.reportTypeId !== initial.reportTypeId)
    body.report_type_id = Number(values.reportTypeId);
  if (values.severity !== initial.severity && values.severity !== '')
    body.severity = values.severity;

  const texts = [
    ['description', 'description', MAX_DESCRIPTION],
    ['locationText', 'location_text', MAX_LOCATION_TEXT],
    ['area', 'administrative_area', MAX_AREA],
  ] as const;
  for (const [field, key, max] of texts) {
    const next = values[field].trim();
    if (charCount(next) > max) errors[field] = 'tooLong';
    else if (next !== initial[field].trim()) body[key] = next;
  }

  const latChanged = values.latitude.trim() !== initial.latitude.trim();
  const lngChanged = values.longitude.trim() !== initial.longitude.trim();
  if (latChanged || lngChanged) {
    if (values.latitude.trim() === '' || values.longitude.trim() === '') {
      errors.latitude = 'bothCoordinates';
    } else {
      const latitude = coordinate(values.latitude, 90);
      const longitude = coordinate(values.longitude, 180);
      if (latitude === null) errors.latitude = 'latitudeRange';
      if (longitude === null) errors.longitude = 'longitudeRange';
      if (latitude !== null && longitude !== null) body.location = { latitude, longitude };
    }
  }

  if (Object.keys(errors).length === 0 && Object.keys(body).length === 0) errors.form = 'noChanges';
  return { body, errors };
}

/** i18n key (under `web:ops.close.`) or null when the reason is valid. */
export function closeReasonError(reason: string): 'required' | 'tooLong' | null {
  const trimmed = reason.trim();
  if (trimmed === '') return 'required';
  return charCount(trimmed) > MAX_CLOSE_REASON ? 'tooLong' : null;
}
