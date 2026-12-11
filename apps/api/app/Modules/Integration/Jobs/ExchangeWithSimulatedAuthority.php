<?php

namespace App\Modules\Integration\Jobs;

use App\Modules\Integration\Gateways\AuthorityGateway;
use App\Modules\Integration\Queries\SimulatedIntegrationQuery;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * FR-039 after an assignment commits (S7-D12): send the identity-free projection to the authority gateway and
 * store one log row. A failure is logged without payloads and never touches the assignment.
 */
final class ExchangeWithSimulatedAuthority implements ShouldQueue
{
    use Queueable;

    public function __construct(public readonly string $assignmentId)
    {
        $this->afterCommit();
        $this->onQueue('default');
    }

    public function handle(AuthorityGateway $gateway, SimulatedIntegrationQuery $logs): void
    {
        try {
            $exchange = $logs->payloadFor($this->assignmentId);
            if ($exchange === null) {
                return;
            }
            $response = $gateway->send($exchange['authority'], $exchange['payload']);
            $logs->insert($this->assignmentId, $exchange['authority'], $exchange['payload'], $response);
        } catch (Throwable $e) {
            Log::warning('integration.simulated_exchange_failed', ['assignment_id' => $this->assignmentId, 'exception' => $e::class]);
        }
    }
}
