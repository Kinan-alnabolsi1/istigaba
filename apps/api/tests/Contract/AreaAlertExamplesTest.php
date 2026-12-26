<?php

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Testing\TestResponse;
use Tests\Contract\Concerns\ContractValidator;

it('FR-012 FR-027 links the example notification to a private paged alert and enforces the shared read limits', function () {
    $doc = ContractValidator::document();
    $paths = $doc['paths'];
    foreach (['/me/area-alerts', '/operations/alerts', '/operations/alerts/{alertId}'] as $path) {
        $responses = $paths[$path]['get']['responses'];
        expect(isset($responses[429]))->toBeTrue();
        if (! str_contains($path, '{')) {
            expect(isset($responses[400]))->toBeTrue();
        }
    }
    $fixture = static function (string $path, string $name) use ($paths) {
        $value = $paths[$path]['get']['responses'][200]['content']['application/json']['examples'][$name]['value'];
        ContractValidator::assert(TestResponse::fromBaseResponse(new JsonResponse($value), Request::create('/')), $path);

        return $value;
    };
    $page = $fixture('/me/area-alerts', 'areaAlerts');
    expect($page['data'])->toHaveCount(2)->and($page['meta']['total'])->toBe(2)
        ->and($page['data'][0])->not->toHaveKey('created_by');
    $item = $fixture('/me/notifications', 'geographicAlert')['data'][0];
    expect($item['alert_id'])->toBe($page['data'][0]['id']);
    expect($doc['components']['schemas']['CreateGeographicAlertRequest']['properties']['radius_m']['maximum'])->toBe(50000);
})->group('FR-012', 'FR-027');
