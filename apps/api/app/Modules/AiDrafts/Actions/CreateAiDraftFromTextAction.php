<?php

namespace App\Modules\AiDrafts\Actions;

use App\Modules\AiDrafts\DTOs\AiDraftData;
use App\Modules\AiDrafts\DTOs\NewAiDraftData;
use App\Modules\AiDrafts\Enums\ExtractSource;
use App\Modules\AiDrafts\Enums\InputMode;
use App\Modules\AiDrafts\Gateways\AiServiceGateway;
use App\Modules\AiDrafts\Queries\AiDraftQuery;
use App\Modules\AiDrafts\Queries\AiDraftWriteQuery;
use App\Modules\AiDrafts\Quota\AiDraftQuota;
use App\Modules\AiDrafts\Services\AiTypeSlugMap;
use App\Modules\AiDrafts\Services\SourceText;
use App\Support\Time\Deadline;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * createAiDraftFromText (FR-013, FR-015). The typed text is cleaned (T3) and becomes both the source text
 * and the initial proposed description (T4, A-4). Only the text crosses to the AI component (H3). No report
 * is created (H5). Quota: §3.7; errors: §3.8 ERR-MAP; write: DB-TO.
 */
final readonly class CreateAiDraftFromTextAction
{
    public function __construct(
        private AiServiceGateway $gateway,
        private AiDraftQuota $quota,
        private AiTypeSlugMap $slugs,
        private AiDraftWriteQuery $writer,
        private AiDraftQuery $drafts,
    ) {}

    public function handle(string $userId, string $inputText, bool $isAnonymous, Deadline $deadline): AiDraftData
    {
        $text = SourceText::clean($inputText);
        if ($text === '') {
            throw ValidationException::withMessages(['input_text' => [(string) trans('validation.required', ['attribute' => 'input_text'])]]);
        }

        return $this->quota->run($userId, function () use ($userId, $text, $isAnonymous, $deadline): AiDraftData {
            $extraction = $this->gateway->extract($text, $deadline, ExtractSource::Text);
            $draft = new NewAiDraftData(
                id: (string) Str::uuid(),
                userId: $userId,
                inputMode: InputMode::Text,
                inputText: $text,
                extractedTypeId: $this->slugs->typeId($extraction->typeSlug, $userId),
                extractedSeverity: $extraction->severity,
                extractedLocationText: $extraction->locationText,
                extractedDescription: $text,
                isAnonymous: $isAnonymous,
                sttModelVersion: null,
                nlpModelVersion: $extraction->nlpModelVersion,
            );
            $this->writer->insert($draft, $deadline);

            return $this->drafts->findForAuthor($draft->id, $userId)
                ?? throw new RuntimeException('The new AI draft could not be read back.');
        });
    }
}
