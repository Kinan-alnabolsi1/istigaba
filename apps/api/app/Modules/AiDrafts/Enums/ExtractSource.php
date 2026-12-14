<?php

namespace App\Modules\AiDrafts\Enums;

/**
 * Where the text sent to /extract came from. It decides how `input_too_long` is answered (S8 §3.8 F3):
 * typed text → 422 the citizen can fix; a transcript → 503 + fallback (the citizen can't shorten audio).
 */
enum ExtractSource: string
{
    case Text = 'text';
    case Transcript = 'transcript';
}
