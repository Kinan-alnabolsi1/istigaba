<?php

namespace App\Modules\Audit\Http\Requests;

use App\Modules\Audit\DTOs\AuditLogFilterData;
use App\Support\Http\FailsAsMalformedQuery;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;

/**
 * listAuditLogs query (FR-035). `from` / `to` are RFC 3339 date-times (with `Z` or an offset, optional
 * milliseconds), compared in UTC, inclusive. A value that breaks its rule, or `from` after `to`, is 400
 * `malformed_request` (no 422 in this operation).
 */
final class ListAuditLogsRequest extends FormRequest
{
    use FailsAsMalformedQuery;

    /**
     * Laravel's date_format re-formats the parsed value and compares: `p` writes UTC as `Z`, `P` as
     * `+00:00`, so both are listed to accept either spelling, each with and without milliseconds.
     */
    private const DATE_TIME = 'date_format:Y-m-d\TH:i:sp,Y-m-d\TH:i:sP,Y-m-d\TH:i:s.vp,Y-m-d\TH:i:s.vP';

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return [
            'actor_id' => ['sometimes', 'uuid'],
            'action' => ['sometimes', 'string', 'max:100'],
            'entity_type' => ['sometimes', 'string', 'max:50'],
            'entity_id' => ['sometimes', 'string', 'max:64'],
            'from' => ['sometimes', self::DATE_TIME],
            'to' => ['sometimes', self::DATE_TIME, 'after_or_equal:from'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ];
    }

    public function filter(): AuditLogFilterData
    {
        return new AuditLogFilterData(
            actorId: $this->filled('actor_id') ? (string) $this->query('actor_id') : null,
            action: $this->filled('action') ? (string) $this->query('action') : null,
            entityType: $this->filled('entity_type') ? (string) $this->query('entity_type') : null,
            entityId: $this->filled('entity_id') ? (string) $this->query('entity_id') : null,
            from: $this->filled('from') ? CarbonImmutable::parse((string) $this->query('from'))->utc() : null,
            to: $this->filled('to') ? CarbonImmutable::parse((string) $this->query('to'))->utc() : null,
            page: $this->integer('page', 1),
            perPage: $this->integer('per_page', 25),
        );
    }
}
