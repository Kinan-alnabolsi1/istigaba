<?php

use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use App\Modules\Audit\Models\AuditLog;
use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;

/*
| NFR-010 / H4 audit writer (docs/plans/S2.md §4, A1): one enum for every action name, a Citizen actor
| only on user.* and auth.* actions (S2 Q9), and rows that cannot be changed through the model.
*/

uses(RefreshDatabase::class);

beforeEach(fn () => seedIdentity());

it('NFR-010 audit action values are stable', function () {
    expect(array_map(fn (AuditAction $a) => $a->value, AuditAction::cases()))->toBe([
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
    ]);
})->group('NFR-010');

it('NFR-010 only user.* and auth.* actions allow a Citizen actor', function () {
    $allowed = array_values(array_filter(AuditAction::cases(), fn (AuditAction $a) => $a->allowsCitizenActor()));

    expect(array_map(fn (AuditAction $a) => $a->value, $allowed))->toBe([
        'auth.lockout', 'user.create', 'user.update', 'user.disable', 'user.enable',
        'user.profile_update', 'user.password_change',
    ]);
})->group('NFR-010', 'H1');

it('NFR-010 a Citizen actor is recorded on a user.* action', function () {
    $citizen = userWithRole(Role::CITIZEN);

    app(RecordAuditEntryAction::class)->handle(new AuditEntryData(
        action: AuditAction::UserProfileUpdate,
        entityType: 'user',
        entityId: $citizen->id,
        actorId: $citizen->id,
    ));

    expect(AuditLog::query()->where('actor_id', $citizen->id)->count())->toBe(1);
})->group('NFR-010');

it('NFR-010 H1 a Citizen actor is refused on any other action and nothing is written', function () {
    $citizen = userWithRole(Role::CITIZEN);

    expect(fn () => app(RecordAuditEntryAction::class)->handle(new AuditEntryData(
        action: AuditAction::ReportTypeCreate,
        entityType: 'report_type',
        entityId: '1',
        actorId: $citizen->id,
    )))->toThrow(LogicException::class);

    expect(AuditLog::query()->count())->toBe(0);
})->group('NFR-010', 'H1');

it('NFR-010 staff actors and a null actor are accepted on any action', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    $writer = app(RecordAuditEntryAction::class);

    $writer->handle(new AuditEntryData(action: AuditAction::SettingUpdate, entityType: 'system_setting', entityId: 'k', actorId: $admin->id));
    $writer->handle(new AuditEntryData(action: AuditAction::AuthLockout, entityType: 'login_identifier'));

    expect(AuditLog::query()->count())->toBe(2);
})->group('NFR-010');

it('NFR-010 audit rows cannot be updated or deleted through the model', function () {
    $admin = userWithRole(Role::SYSTEM_ADMINISTRATOR);
    app(RecordAuditEntryAction::class)->handle(new AuditEntryData(
        action: AuditAction::SettingUpdate, entityType: 'system_setting', entityId: 'k', actorId: $admin->id,
    ));
    $row = AuditLog::query()->firstOrFail();

    expect(fn () => $row->update(['reason' => 'changed']))->toThrow(LogicException::class)
        ->and(fn () => $row->delete())->toThrow(LogicException::class)
        ->and(fn () => AuditLog::query()->whereKey($row->id)->delete())->toThrow(LogicException::class)
        ->and(fn () => AuditLog::query()->whereKey($row->id)->update(['reason' => 'x']))->toThrow(LogicException::class);

    expect(AuditLog::query()->firstOrFail()->reason)->toBeNull();
})->group('NFR-010', 'H4');
