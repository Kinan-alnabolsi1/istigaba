<?php

namespace App\Modules\Integration\Gateways;

use Illuminate\Support\Str;

/** FR-039 simulation: no network call to any real system; a canned acknowledgement (S7-D12). */
final class SimulatedAuthorityGateway implements AuthorityGateway
{
    public function send(string $authority, array $payload): array
    {
        return [
            'status' => 'received',
            'reference' => 'SIM-'.Str::upper(Str::random(8)),
            'simulated' => true,
            'message' => 'Simulated acknowledgement: the report was received by the authority.',
            'received_at' => now()->utc()->format('Y-m-d\TH:i:s\Z'),
        ];
    }
}
