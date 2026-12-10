<?php

namespace App\Modules\Operations\DTOs;

/**
 * The fields an operator sent in `updateOperationsReport` (FR-024). Only keys present in the request are set;
 * text values are already trimmed, and an empty text is null (clears the field, S6-D12).
 */
final readonly class ReportChangesData
{
    /**
     * @param  array{report_type_id?: int, severity?: string, description?: string|null, location?: array{latitude: float, longitude: float}, location_text?: string|null, administrative_area?: string|null}  $fields
     */
    public function __construct(public array $fields) {}
}
