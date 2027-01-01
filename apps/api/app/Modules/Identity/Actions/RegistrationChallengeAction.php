<?php

namespace App\Modules\Identity\Actions;

use App\Modules\Identity\Mail\RegistrationCode;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

final class RegistrationChallengeAction
{
    private function digest(string $value): string
    {
        return hash_hmac('sha256', $value, (string) config('app.key'));
    }

    public function send(string $address): void
    {
        $email = RegisterCitizenAction::normalizeEmail($address);
        $key = 'signup:'.$this->digest($email);
        try {
            Cache::lock($key.':lock', 30)->block(2, function () use ($key, $email): void {
                $last = Cache::get($key.':sent');
                if (is_int($last) && $last + 60 > now()->timestamp) {
                    throw $this->wait($last + 60 - now()->timestamp);
                }
                $previous = Cache::get($key);
                do {
                    $code = (string) random_int(100000, 999999);
                    $hash = $this->digest($key.':'.$code);
                } while (is_array($previous) && $previous['hash'] === $hash);

                try {
                    if (! app()->environment('testing') && config('mail.default') !== 'smtp') {
                        throw new RuntimeException('SMTP not configured');
                    }
                    Mail::to($email)->send(new RegistrationCode($code));
                } catch (Throwable) {
                    // Do not propagate SMTP diagnostics or credentials into the exception log.
                    throw new RuntimeException('Registration mail unavailable');
                }
                Cache::put($key, ['hash' => $hash, 'attempts' => 0, 'expires' => now()->timestamp + 600], 600);
                Cache::put($key.':sent', now()->timestamp, 60);
            });
        } catch (LockTimeoutException) {
            throw $this->wait(2);
        }
    }

    public function consume(string $email, string $code): void
    {
        $key = 'signup:'.$this->digest(RegisterCitizenAction::normalizeEmail($email));
        try {
            Cache::lock($key.':lock', 10)->block(2, function () use ($key, $code): void {
                $expect = Cache::get($key);
                if (is_array($expect) && $expect['expires'] > now()->timestamp) {
                    if (hash_equals($expect['hash'], $this->digest($key.':'.$code))) {
                        Cache::forget($key);

                        return;
                    }
                    if (++$expect['attempts'] < 5) {
                        Cache::put($key, $expect, $expect['expires'] - now()->timestamp);
                    } else {
                        Cache::forget($key);
                    }
                }
                throw ValidationException::withMessages(['otp' => [app()->getLocale() === 'ar'
                    ? 'الرمز غير صالح أو انتهت صلاحيته.' : 'The verification code is invalid or expired.']]);
            });
        } catch (LockTimeoutException) {
            throw $this->wait(2);
        }
    }

    private function wait(int $seconds): ThrottleRequestsException
    {
        return new ThrottleRequestsException('Too Many Attempts.', null, ['Retry-After' => (string) max(1, $seconds)]);
    }
}
