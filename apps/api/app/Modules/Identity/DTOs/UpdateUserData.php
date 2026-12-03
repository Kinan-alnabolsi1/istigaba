<?php

namespace App\Modules\Identity\DTOs;

/** Only the fields present in the updateUser PATCH body (`field_unit_id` and `phone` may be explicitly null). */
final readonly class UpdateUserData
{
    /** @param array{role_id?: int, field_unit_id?: int|null, full_name?: string, email?: string, phone?: string|null} $changes */
    public function __construct(public array $changes) {}
}
