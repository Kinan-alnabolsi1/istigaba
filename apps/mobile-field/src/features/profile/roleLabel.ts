import type { RoleName } from '@istigaba/mobile-auth';

/** i18n key of a contract role name (RoleName values contain spaces, so they are mapped). */
export const ROLE_LABEL_KEY: Record<RoleName, string> = {
  Citizen: 'mobile:profile.roles.citizen',
  Dispatcher: 'mobile:profile.roles.dispatcher',
  'Field Unit Representative': 'mobile:profile.roles.fieldUnitRepresentative',
  'System Administrator': 'mobile:profile.roles.systemAdministrator',
};
