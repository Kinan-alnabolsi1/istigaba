<?php

namespace App\Modules\Audit\Enums;

/**
 * Every audit action name (H4, NFR-010, docs/plans/S2.md §4). Later slices add their cases here
 * (report.edit, report.close, identity.reveal, ...). `packages/config` AUDIT_ACTIONS mirrors these values.
 */
enum AuditAction: string
{
    case CitizenDocumentsView = 'citizen.documents_view';
    case CitizenDocumentsReview = 'citizen.documents_review';
    case AuthLockout = 'auth.lockout';
    case UserCreate = 'user.create';
    case UserUpdate = 'user.update';
    case UserDisable = 'user.disable';
    case UserEnable = 'user.enable';
    case UserProfileUpdate = 'user.profile_update';
    case UserPasswordChange = 'user.password_change';
    case RolePermissionsReplace = 'role.permissions_replace';
    case ReportTypeCreate = 'report_type.create';
    case ReportTypeUpdate = 'report_type.update';
    case FieldUnitCreate = 'field_unit.create';
    case FieldUnitUpdate = 'field_unit.update';
    case SettingUpdate = 'setting.update';
    case IdentityReveal = 'identity.reveal';
    /** D-29 (S4 Q1): a staff reveal attempt that failed; the outcome code is in `new_value`. */
    case IdentityRevealFailed = 'identity.reveal_failed';
    /** FR-024: changed operational fields of a report, old and new values (S6-D12). */
    case ReportEdit = 'report.edit';
    /** FR-028: report closed, with the reason (S6-D13). */
    case ReportClose = 'report.close';
    /** FR-026: report assigned or reassigned to a field unit (S7-D6). */
    case ReportAssign = 'report.assign';
    case AlertSend = 'alert.send';
    case ReportExport = 'report.export';

    /**
     * S2 Q9: a Citizen may be the actor only of account actions (user.*, auth.*), never of a row about a
     * report or any other entity, so the audit log can never link a citizen to an anonymous report (H1).
     */
    public function allowsCitizenActor(): bool
    {
        return str_starts_with($this->value, 'user.') || str_starts_with($this->value, 'auth.');
    }
}
