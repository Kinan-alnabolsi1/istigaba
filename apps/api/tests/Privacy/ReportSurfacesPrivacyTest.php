<?php

use App\Modules\Identity\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/*
| H1 (S3): an anonymous report never exposes the reporter on any dispatcher REST surface: queue, map,
| detail (including nested timeline and attachments) and the attachment download headers.
*/

uses(RefreshDatabase::class);

const S3_IDENTITY_KEYS = ['reporter_id', 'user_id', 'full_name', 'email', 'phone', 'device', 'last_known_location', 'uploaded_by', 'file_url'];

/** @return list<string> */
function s3PrivacyKeys(mixed $value): array
{
    if (! is_array($value)) {
        return [];
    }
    $keys = [];
    foreach ($value as $key => $child) {
        $keys[] = (string) $key;
        array_push($keys, ...s3PrivacyKeys($child));
    }

    return $keys;
}

it('H1 FR-009 NFR-013 an anonymous report has zero identity on every S3 dispatcher surface', function () {
    seedIdentity();
    Storage::fake('local');
    $citizen = userWithRole(Role::CITIZEN, ['full_name' => 'Secret Reporter Name', 'phone' => '+963911111111', 'email' => 'secret.reporter@example.test']);
    DB::table('users')->where('id', $citizen->id)->update(['last_known_location' => DB::raw('ST_SetSRID(ST_MakePoint(35.1, 34.9), 4326)::geography'), 'location_consent' => true]);
    $type = (int) DB::table('report_types')->insertGetId(['category' => 'الطوارئ المدنية', 'name' => 'حريق', 'responsible_authority' => 'الدفاع المدني']);
    $image = imagecreatetruecolor(4, 4);
    ob_start();
    imagejpeg($image);
    $jpeg = (string) ob_get_clean();

    $id = $this->post('/api/v1/me/reports', [
        'report_type_id' => (string) $type, 'description' => 'Smoke near the bakery.', 'is_anonymous' => '1',
        'location' => ['latitude' => '33.5', 'longitude' => '36.3'],
        'attachments' => [UploadedFile::fake()->createWithContent('secret-reporter-name.jpg', $jpeg)],
    ], bearer($citizen) + ['Accept' => 'application/json', 'Content-Type' => 'multipart/form-data; boundary=h1'])->assertCreated()->json('id');

    $dispatcher = bearer(userWithRole(Role::DISPATCHER));
    $bodies = [
        $this->getJson('/api/v1/operations/reports', $dispatcher)->assertOk(),
        $this->getJson('/api/v1/operations/reports/map', $dispatcher)->assertOk(),
        $detail = $this->getJson("/api/v1/operations/reports/{$id}", $dispatcher)->assertOk(),
    ];
    $download = $this->get($detail->json('attachments.0.download_url'), $dispatcher)->assertOk();

    foreach ($bodies as $response) {
        $json = $response->json();
        expect(array_intersect(s3PrivacyKeys($json), S3_IDENTITY_KEYS))->toBe([]);
        $text = (string) $response->getContent();
        foreach ([$citizen->id, 'Secret Reporter Name', '+963911111111', 'secret.reporter@example.test', '35.1', '34.9'] as $leak) {
            expect($text)->not->toContain($leak);
        }
    }
    expect($detail->json('reporter'))->toBe(['is_anonymous' => true, 'display_name' => 'Anonymous Reporter'])
        ->and((string) $download->headers->get('Content-Disposition'))->not->toContain('secret');
})->group('FR-009', 'NFR-013');
