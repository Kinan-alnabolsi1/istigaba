<?php

namespace App\Modules\Identity\Actions;

use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use App\Modules\Identity\DTOs\TokenPairData;
use App\Modules\Identity\Enums\LoginApplication;
use App\Modules\Identity\Exceptions\AccountDeactivated;
use App\Modules\Identity\Exceptions\AccountNotAllowedForApplication;
use App\Modules\Identity\Exceptions\InvalidCredentials;
use App\Modules\Identity\Models\User;
use App\Support\Http\PasswordRules;
use App\Support\RateLimiting\LoginLockout;
use Illuminate\Support\Facades\Hash;

/**
 * FR-002 login: check lockout, credentials, activation and the requested application's role
 * before issuing a token pair. Legacy requests omit the application.
 */
final class LoginAction
{
    private static ?string $dummyHash = null;

    public function __construct(
        private readonly LoginLockout $lockout,
        private readonly IssueTokenPairAction $issueTokens,
        private readonly RecordAuditEntryAction $audit,
    ) {}

    public function handle(string $email, string $password, ?string $ip, ?LoginApplication $application): TokenPairData
    {
        $email = RegisterCitizenAction::normalizeEmail($email);
        $this->lockout->ensureNotLocked($email, $ip);

        $user = User::query()->where('email', $email)->first();

        // No password can be longer than the policy allows (S2 Q18), so refuse it before any hashing: the
        // normal 401 for known and unknown emails alike, counted as a failed attempt.
        if (mb_strlen($password) > PasswordRules::MAX) {
            $this->failed($user, $email, $ip);
        }

        if ($user === null) {
            // Unknown email: still run one Argon2id verify so timing does not reveal existence.
            Hash::check($password, self::$dummyHash ??= Hash::make(bin2hex(random_bytes(16))));
        }

        if ($user === null || ! Hash::check($password, $user->password_hash)) {
            $this->failed($user, $email, $ip);
        }

        if (! $user->is_active) {
            throw new AccountDeactivated;
        }

        if ($application !== null && $user->role->name !== $application->requiredRole()) {
            throw new AccountNotAllowedForApplication;
        }

        $this->lockout->clearAccount($email);

        return $this->issueTokens->handle($user);
    }

    /** Counts the failure toward the lockout, audits a lock when one starts, and refuses the login. */
    private function failed(?User $user, string $email, ?string $ip): never
    {
        foreach ($this->lockout->recordFailure($email, $ip) as $lock) {
            $this->audit->handle(new AuditEntryData(
                action: AuditAction::AuthLockout,
                entityType: $user !== null ? 'user' : 'login_identifier',
                entityId: $user?->id,
                newValue: $lock,
                ipAddress: $ip,
            ));
        }

        throw new InvalidCredentials;
    }
}
