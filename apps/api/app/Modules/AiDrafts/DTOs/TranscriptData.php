<?php

namespace App\Modules\AiDrafts\DTOs;

/** /transcribe result: the raw transcript (T2, memory only, never stored or logged) and the STT version. */
final readonly class TranscriptData
{
    public function __construct(
        public string $text,
        public string $sttModelVersion,
    ) {}
}
