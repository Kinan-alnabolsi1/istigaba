// Localized message for a failed workflow action (CLAUDE.md web-ops: 409 and 422 handled explicitly).
import { isApiError } from '@istigaba/api-client';
import type { TFunction } from 'i18next';

export function actionErrorMessage(error: unknown, t: TFunction): string {
  if (!isApiError(error)) return t('web:ops.actions.failed');
  if (error.status === 409) {
    return error.code === 'report_closed' || error.code === 'report_already_closed'
      ? t('web:ops.actions.closedReadOnly')
      : t('web:ops.actions.conflict');
  }
  if (error.status === 422) {
    const first = error.errors ? Object.values(error.errors)[0]?.[0] : undefined;
    // Field messages come from the API already localized by Accept-Language.
    return first ?? t(`errors:${error.code}`, { defaultValue: t('web:ops.actions.failed') });
  }
  return t(`errors:${error.code}`, { defaultValue: t('web:ops.actions.failed') });
}
