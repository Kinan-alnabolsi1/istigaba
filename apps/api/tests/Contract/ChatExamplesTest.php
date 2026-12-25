<?php

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Testing\TestResponse;
use Tests\Contract\Concerns\ContractValidator;

it('FR-025 validates named chat examples for both audiences with matching report ids', function () {
    $paths = ContractValidator::document()['paths'];
    foreach (['me', 'operations'] as $audience) {
        $path = '/'.$audience.'/reports/{reportId}/chat-messages';
        $operations = $paths[$path];
        expect($operations['get']['responses'][429] ?? null)->not->toBeNull();
        $header = $operations['post']['responses'][429]['headers']['Retry-After'];
        $delay = $header['examples']['limited']['value'] ?? $header['example'];
        expect($delay)->toBeGreaterThan(0);
        foreach ([200 => ['thread', 'afterId', 'empty'], 201 => ['sent'], 409 => ['reportClosed'], 422 => ['invalidMessage'], 429 => ['limited']] as $status => $names) {
            $verb = $status === 200 ? 'get' : 'post';
            foreach ($names as $name) {
                $data = $operations[$verb]['responses'][$status]['content']['application/json']['examples'][$name]['value'];
                $response = TestResponse::fromBaseResponse(new JsonResponse($data, $status, ['Retry-After' => (string) $delay]), Request::create('/', $verb));
                ContractValidator::assert($response, $path);
                foreach ($data['data'] ?? ($status === 201 ? [$data] : []) as $message) {
                    expect($message['report_id'])->toBe('7d1c2b8e-4a5b-4c6d-8e7f-90a1b2c3d4e5')
                        ->and($message['id'])->toBeGreaterThan(0)
                        ->and(isset($message['sender']))->toBe($audience === 'operations');
                }
            }
        }
    }
    $path = '/me/reports/{reportId}';
    foreach (['chatAnonymous', 'closed', 'identified', 'sos'] as $name) {
        $data = $paths[$path]['get']['responses'][200]['content']['application/json']['examples'][$name]['value'];
        ContractValidator::assert(TestResponse::fromBaseResponse(new JsonResponse($data), Request::create('/')), $path);
    }
})->group('FR-025');
