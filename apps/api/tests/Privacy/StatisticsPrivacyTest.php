<?php

use App\Modules\Audit\Models\AuditLog;
use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;

uses(RefreshDatabase::class);

const DOWNLOAD_URI = '/api/v1/operations/exports?';

beforeEach(function () {
    seedIdentity();
    $this->operator = userWithRole(Role::DISPATCHER);
    $this->headers = bearer($this->operator);
});

it('FR-029 FR-030 NFR-013 NFR-010 exports only allowed fields and audits both datasets', function (string $format, string $dataset) {
    $person = userWithRole(Role::CITIZEN, ['full_name' => 'Private Canary']);
    $type = insertReportType('Canary Type', '=A1&"');
    foreach ([false, true] as $anon) {
        $id = insertReport($person, $type, ['description' => 'Canary body', 'location_text' => 'Canary text', 'administrative_area' => 'Canary area', 'point' => [33.523411, 36.27], 'is_anonymous' => $anon]);
    }
    insertReport($person, $type, ['severity' => 'critical']);
    $args = http_build_query(['administrative_area' => 'Canary area', 'format' => $format, 'dataset' => $dataset]);
    $r = $this->getJson(DOWNLOAD_URI.$args, $this->headers)->assertOk()->assertMatchesContract()->assertDownload("istigaba-$dataset.$format");
    expect($r->headers->get('Cache-Control'))->toContain('no-store', 'private');
    $body = $r->content();
    if ($format === 'pdf') {
        expect($body)->toStartWith('%PDF-')->toContain('startxref', '%%EOF', $dataset === 'reports' ? 'manual' : 'Total reports');
    } else {
        $file = tmpfile();
        fwrite($file, $body);
        $zip = new ZipArchive;
        expect($zip->open(stream_get_meta_data($file)['uri']))->toBeTrue();
        $body = $zip->getFromName('xl/worksheets/sheet1.xml');
        expect(simplexml_load_string($body))->not->toBeFalse();
        expect($body)->toContain('inlineStr', '=A1&amp;')->not->toContain('<f>');
        $zip->close();
        fclose($file);
    }
    $audit = DB::table('audit_logs')->where('action', 'report.export')->sole();
    expect($audit->actor_id)->toBe($this->operator->id);
    expect(json_decode($audit->new_value, true))->toEqual(compact('dataset', 'format'));
    foreach ([$body, $audit->new_value] as $text) {
        expect($text)->not->toContain('Canary', 'critical', $id, $person->id, $person->phone, '33.523411', 'reporter_id');
    }
    foreach (['overview', 'heatmap'] as $read) {
        $r = $this->getJson('/api/v1/operations/statistics/'.$read, $this->headers)->assertOk()->assertMatchesContract();
        expect($r->content())->not->toContain('Canary', $person->id, $id, $person->phone);
    }
})->with(['pdf', 'xlsx'])->with(['reports', 'statistics'])->group('FR-029', 'FR-030', 'NFR-010', 'NFR-013');

it('FR-030 NFR-011 validates export scope and shares the hourly limit across formats per operator', function () {
    config(['rate-limits.export.per_hour' => 2]);
    $this->getJson(DOWNLOAD_URI.'dataset=reports&format=csv', $this->headers)->assertUnprocessable()->assertMatchesContract();
    $this->getJson(DOWNLOAD_URI.'dataset=statistics&format=pdf', $this->headers)->assertOk()->assertMatchesContract();
    $url = DOWNLOAD_URI.'dataset=reports&format=xlsx';
    $this->getJson($url, $this->headers)->assertTooManyRequests()->assertHeader('Retry-After')->assertMatchesContract();
    $this->getJson($url, bearer(userWithRole(Role::DISPATCHER)))->assertOk()->assertMatchesContract();
    $this->assertDatabaseCount('audit_logs', 2);
})->group('FR-030', 'NFR-011');

it('FR-030 NFR-010 refuses file release if audit persistence fails', function () {
    $events = AuditLog::getEventDispatcher();
    AuditLog::setEventDispatcher(clone $events);
    try {
        AuditLog::creating(static function () {
            throw new RuntimeException('Test refused audit');
        });
        $this->getJson(DOWNLOAD_URI.'dataset=reports&format=pdf', $this->headers)->assertStatus(500)->assertMatchesContract()->assertHeaderMissing('Content-Disposition');
    } finally {
        AuditLog::setEventDispatcher($events);
    }
})->group('FR-030', 'NFR-010');

it('FR-030 paginates PDF with a valid cross-reference offset and escaped literal categories', function () {
    $person = userWithRole(Role::CITIZEN);
    $type = insertReportType('Test', 'name) Tj (');
    for ($i = 0; $i < 29; $i++) {
        insertReport($person, $type);
    }
    $bytes = $this->getJson(DOWNLOAD_URI.'dataset=reports&format=pdf', $this->headers)->assertOk()->assertMatchesContract()->content();
    expect($bytes)->toContain('/Count 2', 'name\) Tj \(');
    preg_match('/startxref\n(\d+)/', $bytes, $matches);
    expect(substr($bytes, (int) $matches[1], 4))->toBe('xref');
    expect(substr_count($bytes, '(manual) Tj'))->toBe(29);
})->group('FR-030');
