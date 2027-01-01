<?php

use App\Modules\Identity\Actions\RegistrationChallengeAction;
use App\Modules\Identity\Mail\RegistrationCode;
use App\Modules\Identity\Models\User;
use Database\Factories\UserFactory;
use Database\Seeders\IdentitySeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use PHPOpenSourceSaver\JWTAuth\Facades\JWTAuth;
use Tests\TestCase;

/*
| Every test names its FR/NFR (or S0) ID in the test name and in ->group() (CLAUDE.md §3.1).
| Architecture tests run without the application.
*/
pest()->extend(TestCase::class)->in('Feature', 'Database', 'Contract', 'Privacy', 'Unit');

/** Roles, D-34 permissions and the role map (FR-004). */
function seedIdentity(): void
{
    Artisan::call('db:seed', ['--class' => IdentitySeeder::class, '--force' => true]);
}

/** @param array<string, mixed> $attributes */
function userWithRole(string $role, array $attributes = []): User
{
    return UserFactory::new()->withRole($role)->create($attributes);
}

/** A real access token for the user, as login would issue it. */
function accessTokenFor(User $user): string
{
    return JWTAuth::fromUser($user);
}

/** @return array<string, string> */
function bearer(User $user): array
{
    return ['Authorization' => 'Bearer '.accessTokenFor($user)];
}

/** @return array{id_front:string,id_back:string} */
function identitySamples(): array
{
    return [
        'id_front' => base64_encode((string) UploadedFile::fake()->image('front.jpg', 12, 10)->get()),
        'id_back' => base64_encode((string) UploadedFile::fake()->image('back.jpg', 10, 12)->get()),
    ];
}

/** @return array{otp:string,id_front:string,id_back:string} */
function verifiedRegistration(string $email): array
{
    Mail::fake();
    app(RegistrationChallengeAction::class)->send($email);
    $sent = Mail::sent(RegistrationCode::class)->sole();

    return identitySamples() + ['otp' => $sent->code];
}

/** Seeded role id by name (S2 admin tests). */
function roleIdOf(string $name): int
{
    return (int) DB::table('roles')->where('name', $name)->value('id');
}

/**
 * A real login: access and refresh token, as a client holds them.
 *
 * @return array{access_token: string, refresh_token: string}
 */
function tokenPairFor(object $test, string $email, string $password = UserFactory::PASSWORD): array
{
    /** @var array{access_token: string, refresh_token: string} */
    return $test->postJson('/api/v1/auth/login', ['email' => $email, 'password' => $password])->assertOk()->json();
}

/** A field unit row for tests that link representatives (B-2 adds the API). */
function newFieldUnit(string $name = 'Mazzeh Police 2', string $type = 'شرطة'): int
{
    return (int) DB::table('field_units')->insertGetId(['name' => $name, 'unit_type' => $type]);
}

/**
 * A report row with its first timeline row (S6 workflow tests). `point` = [latitude, longitude].
 *
 * @param  array<string, mixed>  $attributes
 */
function insertReport(User $owner, int $typeId, array $attributes = []): string
{
    $id = (string) Str::uuid();
    $point = $attributes['point'] ?? null;
    unset($attributes['point']);
    DB::table('reports')->insert($attributes + [
        'id' => $id, 'reporter_id' => $owner->id, 'report_type_id' => $typeId, 'source' => 'manual',
        'is_anonymous' => false, 'description' => 'Report body', 'current_status' => 'received',
        'created_at' => now(), 'updated_at' => now(),
    ]);
    if ($point !== null) {
        DB::update('UPDATE reports SET location = ST_SetSRID(ST_MakePoint(?, ?), 4326)::geography WHERE id = ?', [$point[1], $point[0], $id]);
    }
    DB::table('report_timeline')->insert(['report_id' => $id, 'status' => 'received', 'changed_at' => $attributes['created_at'] ?? now()]);

    return $id;
}

/** A report type row (S6 workflow tests). */
function insertReportType(string $name = 'حريق', string $category = 'الطوارئ المدنية', string $authority = 'الدفاع المدني'): int
{
    return (int) DB::table('report_types')->insertGetId(['category' => $category, 'name' => $name, 'responsible_authority' => $authority]);
}

/** S7: an active Field Unit Representative of the unit. */
function representativeOf(int $unitId, array $attributes = []): User
{
    return userWithRole('Field Unit Representative', $attributes + ['field_unit_id' => $unitId]);
}

/**
 * S7: an assignment row written directly (state set-up for transition tests). Timestamps follow the status.
 *
 * @param  array<string, mixed>  $attributes
 */
function insertAssignment(string $reportId, int $unitId, User $by, string $status = 'assigned', array $attributes = []): string
{
    $id = (string) Str::uuid();
    $stages = ['assigned' => [], 'en_route' => ['en_route_at'], 'on_site' => ['en_route_at', 'on_site_at'],
        'mission_completed' => ['en_route_at', 'on_site_at', 'completed_at'], 'cancelled' => ['cancelled_at']];
    $times = array_fill_keys($stages[$status], now());
    DB::table('assignments')->insert($attributes + $times + [
        'id' => $id, 'report_id' => $reportId, 'field_unit_id' => $unitId, 'assigned_by' => $by->id,
        'mission_status' => $status, 'assigned_at' => now()->subMinute(),
    ]);

    return $id;
}
