// The four fixed roles (SRS, IdentitySeeder): the localized label key and the role pill tone
// (DESIGN_TOKENS.md §5.7). The role NAME from the API is the stable identifier; ids come from listRoles.

export const ROLE_META = {
  'System Administrator': {
    labelKey: 'web:admin.roleNames.admin',
    descKey: 'admin',
    tone: 'role-admin',
  },
  Dispatcher: {
    labelKey: 'web:admin.roleNames.dispatcher',
    descKey: 'dispatcher',
    tone: 'role-dispatcher',
  },
  'Field Unit Representative': {
    labelKey: 'web:admin.roleNames.field',
    descKey: 'field',
    tone: 'role-field',
  },
  Citizen: { labelKey: 'web:admin.roleNames.citizen', descKey: 'citizen', tone: 'role-citizen' },
} as const;

export type RoleName = keyof typeof ROLE_META;

/** Display order used by the role cards and radio groups (design Admin p03/p05). */
export const ROLE_ORDER: readonly RoleName[] = [
  'System Administrator',
  'Dispatcher',
  'Field Unit Representative',
  'Citizen',
];

export const FIELD_UNIT_ROLE: RoleName = 'Field Unit Representative';

export function isRoleName(value: string): value is RoleName {
  return value in ROLE_META;
}
