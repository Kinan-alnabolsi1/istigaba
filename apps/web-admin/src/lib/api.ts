// The app's single API client and auth session (CLAUDE.md §9: Axios only through
// @istigaba/api-client). Tokens are held by @istigaba/web-ui/auth: access token in memory, refresh
// token in sessionStorage. web-admin accepts only the System Administrator role (docs/plans/S1.md §5).
import { createWebAuthSession } from '@istigaba/web-ui/auth';
import { useLanguageStore } from '../stores/language.store';

/** The role required to establish a session in this console. */
export const APP_ROLE = 'System Administrator' as const;

/** i18n key of this console's name. */
export const APP_NAME_KEY = 'apps:admin' as const;

/** This console in the `web` i18n namespace and <html data-app> (`web:admin.*`). */
export const APP_ID: 'ops' | 'admin' = 'admin';

export const session = createWebAuthSession({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  application: 'web-admin',
  appRole: APP_ROLE,
  getLanguage: () => useLanguageStore.getState().language,
});

export const api = session.api;
