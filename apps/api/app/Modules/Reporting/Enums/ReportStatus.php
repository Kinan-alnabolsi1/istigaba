<?php

namespace App\Modules\Reporting\Enums;

use InvalidArgumentException;

/** DBML `report_status`, in enum order. `open` is a query-only alias (openapi `ReportStatusFilter`). */
enum ReportStatus: string
{
    case Received = 'received';
    case UnderReview = 'under_review';
    case Assigned = 'assigned';
    case EnRoute = 'en_route';
    case OnSite = 'on_site';
    case MissionCompleted = 'mission_completed';
    case Closed = 'closed';

    public const OPEN_ALIAS = 'open';

    /**
     * Splits comma lists, expands `open`, then deduplicates in enum order.
     *
     * @param  list<string>  $raw  one entry per `status` key in the query
     * @return list<string>
     *
     * @throws InvalidArgumentException with message `empty` or `unknown`
     */
    public static function parseFilter(array $raw): array
    {
        $wanted = [];
        foreach ($raw as $value) {
            foreach (explode(',', $value) as $item) {
                if ($item === '') {
                    throw new InvalidArgumentException('empty');
                }
                if ($item === self::OPEN_ALIAS) {
                    foreach (self::cases() as $case) {
                        if ($case !== self::Closed) {
                            $wanted[$case->value] = true;
                        }
                    }

                    continue;
                }
                if (self::tryFrom($item) === null) {
                    throw new InvalidArgumentException('unknown');
                }
                $wanted[$item] = true;
            }
        }

        return array_values(array_map(
            static fn (self $case): string => $case->value,
            array_filter(self::cases(), static fn (self $case): bool => ($wanted[$case->value] ?? false) === true),
        ));
    }
}
