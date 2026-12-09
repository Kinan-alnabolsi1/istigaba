<?php

namespace App\Support\Http;

use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;

/**
 * Parses the original QUERY_STRING for the S3 report reads (openapi `ReportStatusFilter`). PHP keeps only
 * the last of repeated keys, so repeated `status` keys are read from the raw string instead.
 *
 * Structural problems (bare key, malformed escape, invalid UTF-8, control character, empty name or pair,
 * bracket key, repeated singleton) are 400 `malformed_request`. A well-formed key the operation does not
 * support is 422 with an error under that key.
 */
final class RawQuery
{
    /**
     * @param  list<string>  $allowed  keys the operation accepts
     * @param  list<string>  $repeatable  keys that may appear more than once (values collected in a list)
     * @return array<string, string|list<string>>
     */
    public static function parse(Request $request, array $allowed, array $repeatable = []): array
    {
        $raw = (string) $request->server->get('QUERY_STRING', '');
        if ($raw === '') {
            return [];
        }

        $values = [];
        $unsupported = [];
        foreach (explode('&', $raw) as $pair) {
            if ($pair === '' || ! str_contains($pair, '=')) {
                throw new BadRequestHttpException('Malformed query string.');
            }
            [$rawName, $rawValue] = explode('=', $pair, 2);
            $name = self::decode($rawName);
            $value = self::decode($rawValue);
            if ($name === '' || strpbrk($name, '[]') !== false) {
                throw new BadRequestHttpException('Malformed query string.');
            }
            if (in_array($name, $repeatable, true)) {
                $list = $values[$name] ?? [];
                $list = is_array($list) ? $list : [$list];
                $list[] = $value;
                $values[$name] = $list;

                continue;
            }
            if (array_key_exists($name, $values) || in_array($name, $unsupported, true)) {
                throw new BadRequestHttpException('Malformed query string.');
            }
            if (! in_array($name, $allowed, true)) {
                $unsupported[] = $name;

                continue;
            }
            $values[$name] = $value;
        }

        if ($unsupported !== []) {
            throw ValidationException::withMessages(array_fill_keys($unsupported, [(string) trans('validation.unsupported_filter')]));
        }

        return $values;
    }

    private static function decode(string $part): string
    {
        if (preg_match('/%(?![0-9A-Fa-f]{2})/', $part) === 1) {
            throw new BadRequestHttpException('Malformed query string.');
        }
        $decoded = urldecode($part);
        if (! mb_check_encoding($decoded, 'UTF-8') || preg_match('/[\x00-\x1F\x7F]/', $decoded) === 1) {
            throw new BadRequestHttpException('Malformed query string.');
        }

        return $decoded;
    }
}
