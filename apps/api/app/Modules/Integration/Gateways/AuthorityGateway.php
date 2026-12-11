<?php

namespace App\Modules\Integration\Gateways;

/**
 * The boundary to the competent authorities (FR-039). Receives the identity-free operations projection of an
 * assigned report and returns the authority's reply. Only the simulation exists; a real integration implements
 * this interface later (FUT-005) without touching the assignment flow.
 */
interface AuthorityGateway
{
    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    public function send(string $authority, array $payload): array;
}
