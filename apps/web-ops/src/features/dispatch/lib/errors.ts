// Localized message for a failed dispatch action (409 and 422 handled explicitly, web-ops CLAUDE.md).
import { isApiError } from '@istigaba/api-client';
import type { TFunction } from 'i18next';

export function dispatchErrorMessage(error: unknown, t: TFunction): string {
  if (!isApiError(error)) return t('web:ops.actions.failed');
  if (error.status === 422) {
    const first = error.errors ? Object.values(error.errors)[0]?.[0] : undefined;
    // Field messages come from the API already localized by Accept-Language.
    if (first) return first;
  }
  // 409 codes (active_assignment_exists, same_unit, concurrent_assignment, invalid_state_transition,
  // report_closed) and 404 all have catalogued messages.
  return t(`errors:${error.code}`, { defaultValue: t('web:ops.actions.failed') });
}
