<?php

namespace App\Modules\Identity\Services;

use Illuminate\Support\Facades\Crypt;
use Illuminate\Validation\ValidationException;

final class CitizenImage
{
    // 4 MiB maximum decoded size for each source. Only server-encoded JPEG is persisted.
    public const MAX_BASE64 = 5592408;

    public static function seal(string $value, string $field): string
    {
        $bytes = base64_decode($value, true);
        $header = is_string($bytes) && strlen($bytes) <= 4194304 ? @getimagesizefromstring($bytes) : false;
        if (! is_string($bytes) || ! $header || ! in_array($header[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)
            || $header[0] < 1 || $header[1] < 1 || $header[0] * $header[1] > 16000000) {
            throw self::invalid($field);
        }
        $image = @imagecreatefromstring($bytes);
        if (! $image) {
            throw self::invalid($field);
        }
        ob_start();
        try {
            if (! imagejpeg($image, null, 88)) {
                throw self::invalid($field);
            }
            $jpeg = ob_get_contents();
        } finally {
            ob_end_clean();
        }
        if (! $jpeg || strlen($jpeg) > 4194304) {
            throw self::invalid($field);
        }

        return Crypt::encryptString($jpeg);
    }

    public static function read(?string $cipher): ?string
    {
        return $cipher === null ? null : base64_encode(Crypt::decryptString($cipher));
    }

    private static function invalid(string $field): ValidationException
    {
        return ValidationException::withMessages([$field => [(string) trans('validation.image', ['attribute' => $field])]]);
    }
}
