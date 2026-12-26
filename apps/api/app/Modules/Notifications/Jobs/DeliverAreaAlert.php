<?php

namespace App\Modules\Notifications\Jobs;

use App\Modules\Notifications\Actions\DeliverAreaAlertAction;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

final class DeliverAreaAlert implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    /** @param list<string> $recipients */
    public function __construct(private readonly string $alertId, private readonly array $recipients) {}

    public function handle(DeliverAreaAlertAction $delivery): void
    {
        $delivery->handle($this->alertId, $this->recipients);
    }
}
