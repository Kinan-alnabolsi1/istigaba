<?php

use App\Modules\Reporting\Services\Media\ReportMediaProbe;
use Illuminate\Process\PendingProcess;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;

beforeEach(function () {
    $this->root = storage_path('framework/testing/probe-'.bin2hex(random_bytes(12)));
    File::makeDirectory($this->root, 0700, true);
    config(['report-media.staging' => $this->root]);
});

afterEach(function () {
    File::deleteDirectory($this->root);
});

it('FR-007 NFR-017 removes only abandoned private upload staging and is idempotent', function () {
    Storage::fake('local')->put('reports/kept/voice.m4a', 'permanent');
    $old = $this->root.'/'.str_repeat('a', 32).'.probe';
    $fresh = $this->root.'/'.str_repeat('b', 32).'.probe';
    $foreign = $this->root.'/unrelated.probe';
    $folder = $this->root.'/'.str_repeat('c', 32).'.probe';
    mkdir($folder);
    foreach ([$old, $fresh, $foreign] as $path) {
        file_put_contents($path, 'fixture');
        touch($path, time() - ($path === $fresh ? 60 : 7200));
    }
    $this->artisan('uploads:purge-staging')->expectsOutput('Purged 1 staged uploads.')->assertSuccessful();
    $this->artisan('uploads:purge-staging')->expectsOutput('Purged 0 staged uploads.')->assertSuccessful();
    expect(file_exists($old))->toBeFalse()->and(is_file($fresh))->toBeTrue()
        ->and(is_file($foreign))->toBeTrue()->and(is_dir($folder))->toBeTrue();
    Storage::disk('local')->assertExists('reports/kept/voice.m4a');
})->group('FR-007', 'NFR-017');

it('FR-014 NFR-015 NFR-017 protects a live probe even when its file appears old and unlinks it on return', function () {
    $root = $this->root;
    Process::fake(function (PendingProcess $process) use ($root) {
        $args = $process->command;
        $input = $args[array_search('-i', $args, true) + 1];
        expect(dirname($input))->toBe($root);
        touch($input, time() - 7200);
        $this->artisan('uploads:purge-staging')->expectsOutput('Purged 0 staged uploads.')->assertSuccessful();
        expect(file_get_contents($input))->toBe('fixture');

        return Process::result(output: '{"streams":[]}');
    });
    (new ReportMediaProbe)->inspect('fixture', 'wav', false);
    expect(File::files($root))->toBeEmpty();
})->group('FR-014', 'NFR-015', 'NFR-017');
