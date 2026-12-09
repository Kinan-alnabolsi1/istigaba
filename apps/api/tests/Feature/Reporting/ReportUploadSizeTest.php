<?php

it('FR-007 rejects an oversized multipart body with the localized contract envelope and request ID', function (string $locale) {
    $response = $this->call('POST', '/api/v1/me/reports', server: [
        'CONTENT_LENGTH' => '264241153',
        'CONTENT_TYPE' => 'multipart/form-data; boundary=A04-fixture',
        'HTTP_ACCEPT_LANGUAGE' => $locale,
    ]);

    $response->assertStatus(413)
        ->assertHeader('Content-Language', $locale)
        ->assertExactJsonStructure(['code', 'message', 'request_id'])
        ->assertJsonPath('code', 'payload_too_large')
        ->assertJsonPath('message', trans('errors.payload_too_large', [], $locale))
        ->assertHeader('X-Request-Id', $response->json('request_id'))
        ->assertMatchesContract('/me/reports');
})->with(['ar', 'en'])->group('FR-007', 'NFR-022');
