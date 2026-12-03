<?php

namespace App\Support\Http;

/**
 * Password policy (D-06, S2 Q18): length only, no character-class rules. One rule for every new password
 * (registerCitizen, createUser, changeMyPassword), equal to the contract's minLength/maxLength
 * (tests/Feature/Identity/PasswordPolicyTest.php). Passwords are never trimmed (bootstrap/app.php keeps
 * `new_password` out of TrimStrings next to Laravel's default `password` / `current_password`).
 */
final class PasswordRules
{
    public const MIN = 8;

    /** Bounds the Argon2id cost. Login has no contract maximum; LoginAction refuses longer input before hashing. */
    public const MAX = 128;

    /** @return list<string> */
    public static function new(): array
    {
        return ['required', 'string', 'min:'.self::MIN, 'max:'.self::MAX];
    }
}
