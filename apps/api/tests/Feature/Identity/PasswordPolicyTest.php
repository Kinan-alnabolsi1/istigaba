<?php

use App\Modules\Identity\Models\Role;
use App\Support\Http\PasswordRules;
use Database\Factories\UserFactory;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\Contract\Concerns\ContractValidator;

/*
| D-06 / S2 Q18 password policy: length only, 8..128 characters on register, createUser and change
| password; never trimmed. Login has no contract maximum: a longer password is refused with the normal
| 401 invalid_credentials before any hashing and counts as a failed attempt. createUser is covered in
| tests/Feature/Admin/Users/CreateUserTest.php.
*/

uses(RefreshDatabase::class);

beforeEach(fn () => seedIdentity());

function registrationWith(string $password): array
{
    return verifiedRegistration('sara@example.com') + [
        'full_name' => 'Sara Ahmad',
        'email' => 'sara@example.com',
        'phone' => '+963933123456',
        'password' => $password,
    ];
}

it('NFR-006 PasswordRules equals the contract minLength and maxLength of every create/change password', function () {
    $schemas = ContractValidator::document()['components']['schemas'];
    $fields = [
        $schemas['RegisterRequest']['properties']['password'],
        $schemas['CreateUserRequest']['properties']['password'],
        $schemas['ChangePasswordRequest']['properties']['new_password'],
    ];

    foreach ($fields as $field) {
        expect($field['minLength'])->toBe(PasswordRules::MIN)
            ->and($field['maxLength'])->toBe(PasswordRules::MAX);
    }
    expect($schemas['LoginRequest']['properties']['password'])->not->toHaveKey('maxLength')
        ->and(PasswordRules::new())->toBe(['required', 'string', 'min:8', 'max:128']);
})->group('NFR-006', 'D-06');

it('NFR-006 D-06 register accepts a simple 8-character password and the 128-character maximum', function (string $password) {
    $this->postJson('/api/v1/auth/register', registrationWith($password))->assertCreated();
})->with([
    'eight lower-case letters' => ['abcdefgh'],
    'maximum length' => [str_repeat('a', 128)],
])->group('NFR-006', 'D-06', 'FR-001');

it('NFR-006 D-06 register rejects 7 and 129 characters with 422 on password', function (string $password) {
    $this->postJson('/api/v1/auth/register', registrationWith($password))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['password'])
        ->assertMatchesContract();
})->with([
    'too short' => ['abcdefg'],
    'too long' => [str_repeat('a', 129)],
])->group('NFR-006', 'D-06', 'FR-001');

it('NFR-006 D-06 register stores leading and trailing spaces as typed, and login needs them', function () {
    $this->postJson('/api/v1/auth/register', registrationWith('  pass word  '))->assertCreated();

    $this->postJson('/api/v1/auth/login', ['email' => 'sara@example.com', 'password' => '  pass word  '])->assertOk();
    $this->postJson('/api/v1/auth/login', ['email' => 'sara@example.com', 'password' => 'pass word'])
        ->assertUnauthorized()
        ->assertJson(['code' => 'invalid_credentials']);
})->group('NFR-006', 'D-06', 'FR-001', 'FR-002');

it('NFR-006 D-38 change password stores leading and trailing spaces as typed', function () {
    $user = userWithRole(Role::CITIZEN, ['email' => 'sara@example.com']);

    $this->postJson('/api/v1/me/password', [
        'current_password' => UserFactory::PASSWORD,
        'new_password' => ' spaced pass ',
    ], bearer($user))->assertOk();

    $this->postJson('/api/v1/auth/login', ['email' => 'sara@example.com', 'password' => ' spaced pass '])->assertOk();
    $this->postJson('/api/v1/auth/login', ['email' => 'sara@example.com', 'password' => 'spaced pass'])->assertUnauthorized();
})->group('NFR-006', 'D-06', 'D-38');

it('NFR-006 D-38 change password rejects 129 characters with 422 on new_password', function () {
    $user = userWithRole(Role::CITIZEN);

    $this->postJson('/api/v1/me/password', [
        'current_password' => UserFactory::PASSWORD,
        'new_password' => str_repeat('a', 129),
    ], bearer($user))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['new_password'])
        ->assertMatchesContract();
})->group('NFR-006', 'D-06', 'D-38');

it('FR-002 login with a password over 128 characters is 401 invalid_credentials without hashing', function () {
    userWithRole(Role::CITIZEN, ['email' => 'sara@example.com']);
    Hash::spy();

    $this->postJson('/api/v1/auth/login', ['email' => 'sara@example.com', 'password' => str_repeat('a', 129)])
        ->assertUnauthorized()
        ->assertJson(['code' => 'invalid_credentials'])
        ->assertMatchesContract();

    Hash::shouldNotHaveReceived('check');
    Hash::shouldNotHaveReceived('make');
})->group('FR-002', 'NFR-006');

it('FR-002 NFR-011 an over-long login password counts as a failed attempt toward the lockout', function () {
    userWithRole(Role::CITIZEN, ['email' => 'sara@example.com']);

    foreach (range(1, 5) as $i) {
        $this->withServerVariables(['REMOTE_ADDR' => "10.0.3.{$i}"])
            ->postJson('/api/v1/auth/login', ['email' => 'sara@example.com', 'password' => str_repeat('x', 200)])
            ->assertUnauthorized();
    }

    $this->withServerVariables(['REMOTE_ADDR' => '10.0.4.1'])
        ->postJson('/api/v1/auth/login', ['email' => 'sara@example.com', 'password' => UserFactory::PASSWORD])
        ->assertStatus(429)
        ->assertJson(['code' => 'account_locked']);
})->group('FR-002', 'NFR-011');

it('FR-002 a 128-character login password is still checked normally', function () {
    $user = userWithRole(Role::CITIZEN, ['email' => 'sara@example.com']);
    $user->forceFill(['password_hash' => Hash::make(str_repeat('a', 128))])->save();

    $this->postJson('/api/v1/auth/login', ['email' => 'sara@example.com', 'password' => str_repeat('a', 128)])->assertOk();
})->group('FR-002', 'NFR-006');
