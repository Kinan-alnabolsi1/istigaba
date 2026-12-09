<?php

namespace App\Modules\Reporting\DTOs;

use Carbon\CarbonImmutable;

/**
 * The anonymous reporter's identity returned by revealAnonymousReporterIdentity (FR-037). The only DTO that
 * carries a reporter's email and phone for an anonymous report; built only by RevealReporterIdentityAction
 * and rendered only by AdminRevealedIdentityResource (H1).
 */
final readonly class RevealedIdentityData
{
    public function __construct(
        public string $reportId,
        public string $reporterId,
        public string $fullName,
        public string $email,
        public ?string $phone,
        public CarbonImmutable $revealedAt,
        public int $auditLogId,
    ) {}
}
