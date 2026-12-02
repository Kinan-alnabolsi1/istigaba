import { FormMessage } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { auth } from '../../../lib/api';

/** Explains why the user is back on the sign-in screen (expired session or wrong role). */
export function SignOutNotice() {
  const { t } = useTranslation();
  const reason = auth.useSession((s) => s.reason);
  if (reason === 'roleNotAllowed') {
    return <FormMessage tone="danger" message={t('errors:wrong_app_role')} />;
  }
  if (reason === 'expired') {
    return <FormMessage tone="info" message={t('auth:sessionExpired')} />;
  }
  return null;
}
