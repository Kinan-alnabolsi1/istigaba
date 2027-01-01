// Audit action names, mirroring the backend enum App\Modules\Audit\Enums\AuditAction (same values, same
// order; test/audit-actions.test.ts fails on drift). Used by the web-admin audit log filter; each value
// has a label in @istigaba/i18n `web.admin.audit.actions`.

export const AUDIT_ACTIONS = [
  'citizen.documents_view',
  'citizen.documents_review',
  'auth.lockout',
  'user.create',
  'user.update',
  'user.disable',
  'user.enable',
  'user.profile_update',
  'user.password_change',
  'role.permissions_replace',
  'report_type.create',
  'report_type.update',
  'field_unit.create',
  'field_unit.update',
  'setting.update',
  'identity.reveal',
  'identity.reveal_failed',
  'report.edit',
  'report.close',
  'report.assign',
  'alert.send',
  'report.export',
] as const;

export type AuditActionName = (typeof AUDIT_ACTIONS)[number];
