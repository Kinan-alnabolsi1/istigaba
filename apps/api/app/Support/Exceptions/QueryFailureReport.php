<?php

namespace App\Support\Exceptions;

use Illuminate\Database\QueryException;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Support\Facades\Log;

/**
 * H6 central rule (S5): a failed database query is logged without its values. Laravel's default report
 * puts the SQL with every binding (coordinates, reporter ids, reasons) and the driver message (which can
 * quote a conflicting value) into the log. Here only the SQL template with `?` placeholders, the SQLSTATE
 * code and the connection name are written; the request id comes from the log processors.
 */
final class QueryFailureReport
{
    public static function register(Exceptions $exceptions): void
    {
        $exceptions->report(function (QueryException $e): void {
            Log::error('database.query_failed', [
                'exception' => QueryException::class,
                'sqlstate' => (string) $e->getCode(),
                'connection' => $e->getConnectionName(),
                'sql' => self::mask($e->getSql()),
            ]);
        })->stop();
    }

    /**
     * The SQL template still holds inline literals (the spatial cast writes `ST_GeomFromText('POINT(lng lat)')`
     * into the text, not as a binding). Every quoted string and every number becomes `?`; quoted identifiers
     * ("reports") stay, so the log still says which statement failed.
     */
    public static function mask(string $sql): string
    {
        $masked = preg_replace(["/'(?:[^']|'')*'/", '/(?<![\w"])\d+(?:\.\d+)?(?![\w"])/'], '?', $sql);

        return $masked ?? '?';
    }
}
