<?php

namespace App\Modules\AiDrafts\Gateways;

use App\Modules\AiDrafts\DTOs\ExtractionData;
use App\Modules\AiDrafts\DTOs\TranscriptData;
use App\Modules\AiDrafts\Enums\ExtractSource;
use App\Modules\AiDrafts\Exceptions\AiComponentUnavailable;
use App\Modules\AiDrafts\Exceptions\AiInputTooLong;
use App\Support\Time\Deadline;

/**
 * The only way Laravel talks to apps/ai-service (S8 §3.2). Sends audio or `{text}` plus the request id
 * and the internal key, nothing else (H3, NFR-014). Every call is clipped to the request deadline.
 */
interface AiServiceGateway
{
    /**
     * Streams the audio file to /transcribe. Never retried. The caller owns (and deletes) the file.
     *
     * @throws AiComponentUnavailable
     */
    public function transcribe(string $audioPath, string $filename, Deadline $deadline): TranscriptData;

    /**
     * @throws AiComponentUnavailable
     * @throws AiInputTooLong only for ExtractSource::Text
     */
    public function extract(string $text, Deadline $deadline, ExtractSource $source): ExtractionData;
}
