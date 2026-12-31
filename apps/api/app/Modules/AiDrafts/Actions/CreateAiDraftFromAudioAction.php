<?php

namespace App\Modules\AiDrafts\Actions;

use App\Modules\AiDrafts\DTOs\AiDraftData;
use App\Modules\AiDrafts\DTOs\NewAiDraftData;
use App\Modules\AiDrafts\Enums\ExtractSource;
use App\Modules\AiDrafts\Enums\InputMode;
use App\Modules\AiDrafts\Exceptions\AiComponentUnavailable;
use App\Modules\AiDrafts\Gateways\AiServiceGateway;
use App\Modules\AiDrafts\Queries\AiDraftQuery;
use App\Modules\AiDrafts\Queries\AiDraftWriteQuery;
use App\Modules\AiDrafts\Quota\AiDraftQuota;
use App\Modules\AiDrafts\Services\AiTypeSlugMap;
use App\Modules\AiDrafts\Services\SourceText;
use App\Modules\AiDrafts\Services\VoiceAnalysisText;
use App\Modules\Reporting\Actions\PrepareMediaUploadAction;
use App\Modules\Reporting\Exceptions\InvalidReportMedia;
use App\Modules\Reporting\Exceptions\ReportMediaProbeTimedOut;
use App\Modules\Reporting\Exceptions\ReportMediaProbeUnavailable;
use App\Support\Time\Deadline;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * createAiDraftFromAudio (FR-014, FR-015, FR-018). Plan §3.2 audio path, §3.6 VAL-1 option V-a, §3.8.
 *
 * G1: validation starts only with ≥ 8 s left (5 s validation budget + 3 s for a transcription call and the
 * write reserve). G2: FFprobe gets min(4 s, remaining − 3 s), and starts only with ≥ 1 s. Invalid media →
 * 422 `errors.audio`; a probe timeout or a probe that can't start → 503 + fallback (a file is never called
 * invalid because of time). G3 (≥ 3 s before transcription) is the gateway's own call rule.
 *
 * H2: the uploaded file is deleted in `finally` on every path; the media check deletes its own staging
 * copy. The raw transcript (T2) is cleaned (T3) in memory and never stored or logged as such.
 */
final readonly class CreateAiDraftFromAudioAction
{
    private const VALIDATION_START_SECONDS = 8;

    private const PROBE_CAP_SECONDS = 4;

    private const PROBE_RESERVE_SECONDS = 3;

    public function __construct(
        private PrepareMediaUploadAction $media,
        private AiServiceGateway $gateway,
        private AiDraftQuota $quota,
        private AiTypeSlugMap $slugs,
        private AiDraftWriteQuery $writer,
        private AiDraftQuery $drafts,
    ) {}

    public function handle(string $userId, UploadedFile $audio, bool $isAnonymous, Deadline $deadline): AiDraftData
    {
        $path = $audio->getPathname();
        try {
            $this->validate($audio, $deadline);

            return $this->quota->run($userId, function () use ($userId, $path, $isAnonymous, $deadline): AiDraftData {
                try {
                    $transcript = $this->gateway->transcribe($path, $deadline);
                } finally {
                    // H2: release audio before text extraction or any database work.
                    // The outer finally also covers validation, denied quota and a failed unlink.
                    if (is_file($path)) {
                        @unlink($path);
                    }
                }
                $text = SourceText::clean($transcript->text);
                if ($text === '') {
                    throw new AiComponentUnavailable(inferenceAttempted: true, reason: 'no_speech');
                }
                $analysis = app()->environment('local') ? VoiceAnalysisText::fromTranscript($text) : $text;
                $extraction = $this->gateway->extract($analysis, $deadline, ExtractSource::Transcript);
                $draft = new NewAiDraftData(
                    id: (string) Str::uuid(),
                    userId: $userId,
                    inputMode: InputMode::Voice,
                    inputText: $text,
                    extractedTypeId: $this->slugs->typeId($extraction->typeSlug, $userId),
                    extractedSeverity: $extraction->severity,
                    extractedLocationText: $extraction->locationText,
                    extractedDescription: $text,
                    isAnonymous: $isAnonymous,
                    sttModelVersion: $transcript->sttModelVersion,
                    nlpModelVersion: $extraction->nlpModelVersion,
                );
                $this->writer->insert($draft, $deadline);

                return $this->drafts->findForAuthor($draft->id, $userId)
                    ?? throw new RuntimeException('The new AI draft could not be read back.');
            });
        } finally {
            if (is_file($path)) {
                @unlink($path);
            }
        }
    }

    private function validate(UploadedFile $audio, Deadline $deadline): void
    {
        $remaining = $deadline->remainingSeconds();
        if ($remaining < self::VALIDATION_START_SECONDS) {
            throw new AiComponentUnavailable(inferenceAttempted: false, reason: 'deadline_before_validation');
        }
        $probeSeconds = (int) min(self::PROBE_CAP_SECONDS, floor($remaining - self::PROBE_RESERVE_SECONDS));
        if ($probeSeconds < 1) {
            throw new AiComponentUnavailable(inferenceAttempted: false, reason: 'deadline_before_probe');
        }

        try {
            $prepared = $this->media->handle($audio, $probeSeconds);
        } catch (ReportMediaProbeTimedOut) {
            throw new AiComponentUnavailable(inferenceAttempted: false, reason: 'probe_timeout');
        } catch (ReportMediaProbeUnavailable) {
            Log::error('media.probe_unavailable');
            throw new AiComponentUnavailable(inferenceAttempted: false, reason: 'probe_unavailable');
        } catch (InvalidReportMedia) {
            throw $this->invalidAudio();
        }
        if ($prepared->fileType !== 'audio') {
            throw $this->invalidAudio();
        }
    }

    private function invalidAudio(): ValidationException
    {
        return ValidationException::withMessages(['audio' => [(string) trans('validation.ai_audio_invalid')]]);
    }
}
