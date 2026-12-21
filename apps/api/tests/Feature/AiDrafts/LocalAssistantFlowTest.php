<?php

use App\Modules\AiDrafts\Gateways\AiServiceGateway;
use App\Modules\Identity\Models\Role;
use App\Modules\Operations\Events\OperationsReportCreated;
use App\Modules\Reporting\Services\Media\ReportMediaProbe;
use Database\Seeders\ReportTypeSeeder;
use Illuminate\Broadcasting\BroadcastEvent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Tests\Support\FakeAiServiceGateway;

uses(RefreshDatabase::class);

// Default CI uses fixtures. Only the local rehearsal can supply a process key and a disposable M4A.
it('FR-013 FR-014 FR-015 FR-016 FR-017 FR-018 NFR-014 reviews before sending one anonymous AI report to operations', function (string $mode) {
    $live = getenv('S8_REHEARSE') === '1';
    if ($live) {
        expect(app()->environment('testing'))->toBeTrue()
            ->and(DB::connection()->getDatabaseName())->toBe('istigaba_test')
            ->and(config('ai.service_url'))->toBe('http://127.0.0.1:8001')
            ->and(config('ai.enabled'))->toBeTrue()
            ->and(strlen((string) config('ai.internal_key')))->toBeGreaterThanOrEqual(32)
            ->and(config('logging.default'))->toBe('null');
    } else {
        app()->instance(AiServiceGateway::class, new FakeAiServiceGateway);
        $this->mock(ReportMediaProbe::class)->shouldReceive('inspect')->andReturn([
            'streams' => [['codec_type' => 'audio', 'sample_rate' => '8000', 'duration_ts' => 8000, 'time_base' => '1/8000']],
            'frames' => [['nb_samples' => 8000]],
        ]);
    }
    seedIdentity();
    Artisan::call('db:seed', ['--class' => ReportTypeSeeder::class, '--force' => true]);
    Queue::fake();
    $citizen = userWithRole(Role::CITIZEN);
    $auth = bearer($citizen);
    $ops = bearer(userWithRole(Role::DISPATCHER));
    $base = '/api/v1/me/ai-drafts';
    $count = DB::table('reports')->count();
    $start = hrtime(true);
    if ($mode === 'voice') {
        if ($live) {
            $bytes = file_get_contents((string) getenv('S8_VOICE_COPY'));
            $name = 'voice.m4a';
        } else {
            $bytes = 'RIFF'.pack('V', 16036).'WAVEfmt '.pack('VvvVVvv', 16, 1, 1, 8000, 16000, 2, 16).'data'.pack('V', 16000).str_repeat("\0", 16000);
            $name = 'voice.wav';
        }
        $path = tempnam(sys_get_temp_dir(), 's8demo');
        try {
            file_put_contents($path, $bytes);
            $upload = new UploadedFile($path, $name, null, null, true);
            $created = $this->post($base.'/audio', ['audio' => $upload], $auth + ['Accept' => 'application/json', 'Content-Type' => 'multipart/form-data; boundary=s8demo']);
            expect(is_file($path))->toBeFalse();
        } finally {
            if (is_file($path)) {
                unlink($path);
            }
        }
    } else {
        $created = $this->postJson($base.'/text', ['input_text' => 'في حريق بالمزة والدخان عم يطلع من الطابق الأول'], $auth);
    }
    $createMs = (hrtime(true) - $start) / 1e6;
    expect($created->status())->toBe(201);
    $created->assertMatchesContract()->assertJsonPath('status', 'pending_review')->assertJsonPath('input_mode', $mode);
    $url = $base.'/'.$created->json('id');
    $source = $created->json('input_text');
    expect(is_string($source) && trim($source) !== '')->toBeTrue();
    $this->getJson($url, $auth)->assertOk()->assertMatchesContract();
    $this->getJson($url, $ops)->assertStatus(403);
    $description = 'تمرين محلي فقط، حريق افتراضي في المزة';
    $this->patchJson($url, [
        'extracted_description' => $description,
        'extracted_type_id' => DB::table('report_types')->where('name', 'حريق')->value('id'),
        'extracted_severity' => 'high',
        'extracted_location_text' => 'المزة',
        'is_anonymous' => true,
    ], $auth)->assertOk()->assertMatchesContract()->assertJsonPath('status', 'edited');
    expect(DB::table('reports')->count())->toBe($count);
    Queue::assertNotPushed(BroadcastEvent::class);
    $location = ['location' => ['latitude' => 33.5031, 'longitude' => 36.2489]];
    $begin = hrtime(true);
    $sent = $this->postJson($url.'/confirm', $location, $auth);
    $confirmMs = (hrtime(true) - $begin) / 1e6;
    $sent->assertCreated()->assertMatchesContract()->assertJsonPath('report.source', 'ai_bot')
        ->assertJsonPath('report.status', 'received')->assertJsonPath('report.is_anonymous', true);
    $id = $sent->json('report.id');
    $this->postJson($url.'/confirm', $location, $auth)->assertOk()->assertMatchesContract()->assertJsonPath('report.id', $id);
    expect(DB::table('reports')->count())->toBe($count + 1);
    Queue::assertPushed(BroadcastEvent::class, 1);
    Queue::assertPushedOn('broadcasts', BroadcastEvent::class, function (BroadcastEvent $job) use ($id, $source, $citizen) {
        $event = $job->event;
        expect($event)->toBeInstanceOf(OperationsReportCreated::class);
        $payload = $event->broadcastWith();
        expect($event->broadcastOn()[0]->name)->toBe('private-operations')
            ->and($event->broadcastAs())->toBe('report.created')
            ->and($payload['data']['id'])->toBe($id)
            ->and($payload['data']['source'])->toBe('ai_bot')
            ->and($payload['data']['reporter'])->toBe(OperationsReportCreated::ANONYMOUS_REPORTER);
        $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        foreach ([$source, $citizen->email, $citizen->id, '"input_text"', 'model_version', 'confidence'] as $private) {
            expect(str_contains($json, $private))->toBeFalse();
        }

        return true;
    });
    $list = $this->getJson('/api/v1/operations/reports', $ops)->assertOk()->assertMatchesContract();
    $detail = $this->getJson('/api/v1/operations/reports/'.$id, $ops)->assertOk()->assertMatchesContract()
        ->assertJsonPath('description', $description)->assertJsonPath('ai_extraction.input_mode', $mode)
        ->assertJsonPath('ai_extraction.extracted_description', $description);
    expect(str_contains($list->getContent(), $id))->toBeTrue();
    foreach ([$detail, $list] as $view) {
        $json = json_encode($view->json(), JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        foreach ([$source, $citizen->email, $citizen->id, '"input_text"', 'model_version', 'confidence'] as $private) {
            expect(str_contains($json, $private))->toBeFalse();
        }
    }
    if ($live) {
        fprintf(STDERR, "Local %s create %.1f ms, confirm %.1f ms\n", $mode, $createMs, $confirmMs);
    }
})->with(['text', 'voice'])->group('FR-013', 'FR-014', 'FR-015', 'FR-016', 'FR-017', 'FR-018', 'NFR-014');
