<?php

namespace App\Modules\AiDrafts\Enums;

/** ERD `extraction_status` (FR-016, FR-017). */
enum AiDraftStatus: string
{
    case PendingReview = 'pending_review';
    case Edited = 'edited';
    case Confirmed = 'confirmed';
    case Cancelled = 'cancelled';
}
