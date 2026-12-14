<?php

namespace Tests\Support;

use App\Modules\AiDrafts\DTOs\ExtractionData;
use App\Modules\AiDrafts\DTOs\TranscriptData;
use App\Modules\AiDrafts\Enums\ExtractSource;
use App\Modules\AiDrafts\Gateways\AiServiceGateway;
use App\Support\Time\Deadline;
use Closure;
use Throwable;

/** Records every call and answers with a fixed result or a configured failure (S8 A5 action tests). */
final class FakeAiServiceGateway implements AiServiceGateway
{
    /** @var list<array{0: string, 1: string}> operation and the text or audio path it received */
    public array $calls = [];

    /** @var list<string> the bytes of each audio file at the moment it was sent */
    public array $audioSeen = [];

    /** @var list<float> remaining seconds on the deadline at each call */
    public array $deadlines = [];

    public ?Throwable $extractError = null;

    public ?Throwable $transcribeError = null;

    /** Runs inside the call, e.g. to advance a fake clock. */
    public ?Closure $during = null;

    public function __construct(
        public ExtractionData $extraction = new ExtractionData('fire', 'high', 'المزة', 'istigaba-incident-0.1.0+test'),
        public TranscriptData $transcript = new TranscriptData("  في حريق\u{200B}  بالمزة ", 'large-v3-turbo@test/int8'),
    ) {}

    public function transcribe(string $audioPath, string $filename, Deadline $deadline): TranscriptData
    {
        $this->calls[] = ['transcribe', $audioPath];
        $this->deadlines[] = $deadline->remainingSeconds();
        $this->audioSeen[] = is_file($audioPath) ? (string) file_get_contents($audioPath) : '';
        if ($this->during !== null) {
            ($this->during)();
        }
        if ($this->transcribeError !== null) {
            throw $this->transcribeError;
        }

        return $this->transcript;
    }

    public function extract(string $text, Deadline $deadline, ExtractSource $source): ExtractionData
    {
        $this->calls[] = ['extract:'.$source->value, $text];
        $this->deadlines[] = $deadline->remainingSeconds();
        if ($this->during !== null) {
            ($this->during)();
        }
        if ($this->extractError !== null) {
            throw $this->extractError;
        }

        return $this->extraction;
    }
}
