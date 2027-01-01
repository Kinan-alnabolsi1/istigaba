<?php

use App\Modules\Identity\Mail\RegistrationCode;
use App\Modules\Identity\Models\Role;
use App\Modules\Identity\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

uses(RefreshDatabase::class);

beforeEach(function () {
    seedIdentity();
    Mail::fake();
    $this->email = 'check@example.test';
    $this->register = '/api/v1/auth/register';
    $this->send = '/api/v1/auth/registration-code';
    $this->body = ['email' => $this->email, 'phone' => '+963933444111', 'full_name' => 'Test', 'password' => 'demo-pass-abc'];
});

it('FR-009 FR-023 operations citizen profile excludes anonymous incidents even with a known ID', function () {
    $this->postJson($this->register, $this->body + verifiedRegistration($this->email))->assertCreated();
    $user = User::where('email', $this->email)->firstOrFail();
    $type = DB::table('report_types')->insertGetId(['category' => 'مدني', 'name' => 'تجريبي', 'responsible_authority' => 'اختبار']);
    $create = fn (bool $hidden) => $this->postJson('/api/v1/me/reports', ['report_type_id' => $type, 'description' => 'Drill', 'is_anonymous' => $hidden], bearer($user))->assertCreated()->json('id');
    $hidden = $create(true);
    $open = $create(false);
    $ops = bearer(userWithRole(Role::DISPATCHER));
    $this->getJson("/api/v1/operations/reports/{$hidden}/citizen", $ops)->assertNotFound();
    $this->getJson("/api/v1/operations/reports/{$open}/citizen", bearer(userWithRole(Role::FIELD_UNIT_REPRESENTATIVE)))->assertForbidden();
    $res = $this->getJson("/api/v1/operations/reports/{$open}/citizen", $ops)->assertOk()
        ->assertJsonPath('status', 'pending')->assertJsonMissingPath('id_front')->assertJsonMissingPath('id_back')
        ->assertJsonCount(1, 'reports')->assertJsonPath('reports.0.id', $open)->assertMatchesContract();
    expect($res->getContent())->not->toContain($hidden);
})->group('FR-009', 'FR-023', 'NFR-014');

it('FR-001 requires both document sides and a one-time email code', function () {
    $this->postJson($this->register, $this->body)->assertUnprocessable()->assertJsonValidationErrors(['otp', 'id_front', 'id_back']);
    $this->postJson($this->send, ['email' => $this->email])->assertNoContent();
    $mail = Mail::sent(RegistrationCode::class)->sole();
    expect($mail->hasTo($this->email))->toBeTrue()
        ->and($mail->code)->toMatch('/^\d{6}$/');
    $this->postJson($this->send, ['email' => strtoupper($this->email)])->assertTooManyRequests()->assertHeader('Retry-After');
    $data = $this->body + identitySamples() + ['otp' => $mail->code];
    $this->postJson($this->register, ['id_front' => 'aW52YWxpZA=='] + $data)->assertUnprocessable()->assertJsonValidationErrors('id_front');
    $this->postJson($this->register, ['email' => 'different@example.test'] + $data)->assertUnprocessable()->assertJsonValidationErrors('otp');
    $this->postJson($this->register, $data)->assertCreated()->assertJsonMissingPath('id_front')->assertMatchesContract();
    $row = DB::table('citizen_identities')->sole();
    expect($row->review_status)->toBe('pending')->and($row->portrait)->toBeNull()
        ->and($row->id_front)->not->toEqual($data['id_front']);
    $this->assertDatabaseCount('users', 1);
})->group('FR-001', 'NFR-014');

it('FR-001 rejects expired, replaced and exhausted codes without creating users', function () {
    $send = function () {
        $this->postJson($this->send, ['email' => $this->email])->assertNoContent();

        return Mail::sent(RegistrationCode::class)->last()->code;
    };
    $data = $this->body + identitySamples();
    $original = $send();
    $this->travel(61)->seconds();
    $new = $send();
    foreach (range(1, 5) as $i) {
        $this->postJson($this->register, $data + ['otp' => $original])->assertUnprocessable()->assertJsonValidationErrors('otp');
    }
    $this->postJson($this->register, $data + ['otp' => $new])->assertUnprocessable();
    $this->travel(61)->seconds();
    $expired = $send();
    $this->travel(601)->seconds();
    $this->postJson($this->register, $data + ['otp' => $expired])->assertUnprocessable();
    $this->assertDatabaseCount('users', 0);
})->group('FR-001', 'NFR-011');

it('FR-001 FR-034 only administrators can read documents and review the current revision', function () {
    $this->postJson($this->register, $this->body + verifiedRegistration($this->email))->assertCreated();
    $id = DB::table('citizen_identities')->value('user_id');
    $path = "/api/v1/admin/users/{$id}/identity";
    foreach ([Role::DISPATCHER, Role::FIELD_UNIT_REPRESENTATIVE, Role::CITIZEN] as $role) {
        $this->getJson($path, bearer(userWithRole($role)))->assertForbidden();
    }
    $admin = bearer(userWithRole(Role::SYSTEM_ADMINISTRATOR));
    $this->getJson($path, $admin)->assertOk()->assertJsonStructure(['id_front', 'id_back', 'status', 'revision'])->assertMatchesContract();
    $this->postJson($path, ['decision' => 'approved', 'revision' => 2], $admin)->assertStatus(409);
    $this->postJson($path, ['decision' => 'approved', 'revision' => 1], $admin)->assertNoContent();
    $this->postJson($path, ['decision' => 'rejected', 'revision' => 1], $admin)->assertStatus(409);
    expect(DB::table('citizen_identities')->value('review_status'))->toBe('approved');
})->group('FR-001', 'FR-034', 'NFR-007');

it('FR-001 FR-034 rejects stale reviews after replacement and keeps audit entries free of documents', function () {
    $this->postJson($this->register, $this->body + verifiedRegistration($this->email))->assertCreated();
    $user = User::where('email', $this->email)->firstOrFail();
    $citizen = bearer($user);
    $admin = bearer(userWithRole(Role::SYSTEM_ADMINISTRATOR));
    $path = "/api/v1/admin/users/{$user->id}/identity";
    $self = '/api/v1/me/identity';
    $replacement = identitySamples() + ['revision' => 1];
    $this->postJson($self, $replacement, $citizen)->assertStatus(409);
    $this->getJson($path, $admin)->assertOk();
    $this->postJson($path, ['decision' => 'rejected', 'revision' => 1], $admin)->assertNoContent();
    $this->getJson($self, $citizen)->assertOk()->assertJsonPath('status', 'rejected')->assertJsonMissingPath('id_front');
    $this->postJson($self, $replacement, $citizen)->assertNoContent();
    $this->postJson($path, ['decision' => 'approved', 'revision' => 1], $admin)->assertStatus(409);
    $this->getJson($self, $citizen)->assertOk()->assertJsonPath('status', 'pending')->assertJsonPath('revision', 2)->assertMatchesContract();
    $this->postJson($path, ['decision' => 'approved', 'revision' => 2], $admin)->assertNoContent();
    $this->getJson($self, $citizen)->assertOk()->assertJsonPath('status', 'approved');
    $audit = DB::table('audit_logs')->whereIn('action', ['citizen.documents_view', 'citizen.documents_review'])->get();
    expect($audit)->toHaveCount(3);
    expect($audit->toJson())->not->toContain('id_front', 'id_back', $replacement['id_front'], $replacement['id_back']);
})->group('FR-001', 'FR-034', 'NFR-007');
