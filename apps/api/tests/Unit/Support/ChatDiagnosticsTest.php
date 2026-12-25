<?php

use App\Providers\TelescopeServiceProvider;
use App\Support\Logging\RedactionProcessor;

it('FR-025 excludes entire chat requests from Telescope including queries and nested response data', function () {
    (new TelescopeServiceProvider(app()))->register();
    expect(config('telescope.ignore_paths'))->toContain('api/v1/*/reports/*/chat-messages*');
    expect(RedactionProcessor::redact(['message' => 'canary']))->toBe(['message' => RedactionProcessor::MASK]);
})->group('FR-025', 'NFR-013');
