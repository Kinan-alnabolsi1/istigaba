<?php

use App\Modules\Identity\Models\Role;
use App\Modules\Reporting\Models\ReportAttachment;
use App\Modules\Reporting\Services\Media\ReportMediaProbe;
use App\Support\Http\AttachmentDownload;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

uses(RefreshDatabase::class);

const A05_URL = '/api/v1/me/reports';

/** A small real JPEG with an EXIF APP1 segment that carries GPS-like data. */
function a05JpegWithExif(): string
{
    $image = imagecreatetruecolor(9, 7);
    ob_start();
    imagejpeg($image);
    $jpeg = (string) ob_get_clean();
    $exif = "Exif\0\0".'II'.pack('vVv', 42, 8, 1).pack('vvVV', 34853, 4, 1, 26).pack('V', 0).'GPS-SECRET';

    return "\xff\xd8\xff\xe1".pack('n', strlen($exif) + 2).$exif.substr($jpeg, 2);
}

function a05Wav(int $samples = 8000): string
{
    $pcm = str_repeat("\0", $samples * 2);
    $body = 'WAVEfmt '.pack('VvvVVvv', 16, 1, 1, 8000, 16000, 2, 16).'data'.pack('V', strlen($pcm)).$pcm;

    return 'RIFF'.pack('V', strlen($body)).$body;
}

/** @return array<string, string> */
function a05Multipart(object $user): array
{
    return bearer($user) + ['Accept' => 'application/json', 'Content-Type' => 'multipart/form-data; boundary=a05'];
}

beforeEach(function () {
    seedIdentity();
    Storage::fake('local');
    $this->citizen = userWithRole(Role::CITIZEN);
    $this->typeId = (int) DB::table('report_types')->insertGetId([
        'category' => 'الطوارئ المدنية', 'name' => 'حريق', 'responsible_authority' => 'الدفاع المدني',
    ]);
    $this->form = ['report_type_id' => (string) $this->typeId, 'description' => 'Smoke at the incident site.'];
    $this->mock(ReportMediaProbe::class)->shouldReceive('inspect')->andReturnUsing(fn (string $bytes) => [
        'streams' => [['codec_type' => 'audio', 'sample_rate' => '8000', 'duration_ts' => 8000, 'time_base' => '1/8000']],
        'frames' => [['nb_samples' => intdiv(strlen($bytes) - 44, 2)]],
    ]);
});

it('FR-007 FR-009 stores multipart attachments with stripped EXIF and returns signed download links', function () {
    $response = $this->post(A05_URL, $this->form + [
        'is_anonymous' => '1',
        'location' => ['latitude' => '33.5138', 'longitude' => '36.2765'],
        'attachments' => [
            UploadedFile::fake()->createWithContent('photo.txt', a05JpegWithExif()),
            UploadedFile::fake()->createWithContent('voice.bin', a05Wav()),
        ],
    ], a05Multipart($this->citizen))->assertCreated()->assertMatchesContract()
        ->assertJsonPath('is_anonymous', true)
        ->assertJsonPath('location', ['latitude' => 33.5138, 'longitude' => 36.2765])
        ->assertJsonCount(2, 'attachments')
        ->assertJsonPath('attachments.0.file_type', 'image')->assertJsonPath('attachments.0.mime_type', 'image/jpeg')
        ->assertJsonPath('attachments.1.file_type', 'audio')->assertJsonPath('attachments.1.mime_type', 'audio/wav')
        ->assertJsonMissingPath('attachments.0.file_url');

    $rows = ReportAttachment::query()->where('report_id', $response->json('id'))->get();
    expect($rows)->toHaveCount(2);
    foreach ($rows as $row) {
        Storage::disk('local')->assertExists($row->file_url);
        expect($row->size_bytes)->toBe(Storage::disk('local')->size($row->file_url))
            ->and($row->file_url)->toStartWith("reports/{$row->report_id}/");
    }
    $image = Storage::disk('local')->get($rows->firstWhere('file_type', 'image')->file_url);
    expect($image)->not->toContain('Exif')->not->toContain('GPS-SECRET')
        ->and(getimagesizefromstring((string) $image)[0])->toBe(9);
    expect($response->json('attachments.0.download_url'))->toContain('/api/v1/me/reports/'.$response->json('id').'/attachments/')
        ->toContain('signature=')->toContain('expires=');
})->group('FR-007', 'FR-009', 'NFR-012', 'NFR-013', 'NFR-016');

it('FR-007 treats an omitted or "0" multipart anonymity as identified', function (?string $value) {
    $form = $value === null ? $this->form : $this->form + ['is_anonymous' => $value];
    $this->post(A05_URL, $form, a05Multipart($this->citizen))
        ->assertCreated()->assertMatchesContract()->assertJsonPath('is_anonymous', false)->assertJsonPath('attachments', []);
})->with(['omitted' => [null], 'zero' => ['0']])->group('FR-007', 'FR-009');

it('FR-007 rejects more than five attachments before writing anything', function () {
    $files = array_map(fn () => UploadedFile::fake()->createWithContent('p.jpg', a05JpegWithExif()), range(1, 6));
    $this->post(A05_URL, $this->form + ['attachments' => $files], a05Multipart($this->citizen))
        ->assertUnprocessable()->assertJsonPath('code', 'validation_failed')->assertJsonValidationErrors(['attachments']);

    $this->assertDatabaseCount('reports', 0)->assertDatabaseCount('report_attachments', 0);
    expect(Storage::disk('local')->allFiles())->toBe([]);
})->group('FR-007', 'NFR-013');

it('FR-007 reports an unsupported file at its position with a localized message and stores nothing', function (string $locale, string $text) {
    $response = $this->post(A05_URL, $this->form + ['attachments' => [
        UploadedFile::fake()->createWithContent('ok.jpg', a05JpegWithExif()),
        UploadedFile::fake()->createWithContent('fake.jpg', 'not an image or audio file'),
    ]], a05Multipart($this->citizen) + ['Accept-Language' => $locale])
        ->assertUnprocessable()->assertMatchesContract()
        ->assertJsonValidationErrors(['attachments.1'])->assertJsonMissingValidationErrors(['attachments.0']);

    expect($response->json('errors')['attachments.1'][0])->toContain($text);
    $this->assertDatabaseCount('reports', 0)->assertDatabaseCount('report_attachments', 0);
    expect(Storage::disk('local')->allFiles())->toBe([]);
})->with([['en', 'Attachment 2'], ['ar', 'المرفق رقم 2']])->group('FR-007', 'NFR-022');

it('FR-007 rolls back the report and removes written files when storing an attachment fails', function () {
    $calls = 0;
    ReportAttachment::creating(function () use (&$calls) {
        if (++$calls === 2) {
            throw new RuntimeException('disk full');
        }
    });

    $this->post(A05_URL, $this->form + ['attachments' => [
        UploadedFile::fake()->createWithContent('a.jpg', a05JpegWithExif()),
        UploadedFile::fake()->createWithContent('b.wav', a05Wav()),
    ]], a05Multipart($this->citizen))->assertStatus(500)->assertJsonPath('code', 'internal_error');

    $this->assertDatabaseCount('reports', 0)->assertDatabaseCount('report_timeline', 0)->assertDatabaseCount('report_attachments', 0);
    expect(Storage::disk('local')->allFiles())->toBe([]);
})->group('FR-007', 'NFR-017');

it('FR-007 JSON bodies still cannot carry attachments', function () {
    $this->postJson(A05_URL, ['report_type_id' => $this->typeId, 'description' => 'x', 'attachments' => []], bearer($this->citizen))
        ->assertUnprocessable()->assertJsonValidationErrors(['attachments']);
})->group('FR-007', 'NFR-013');

it('FR-007 handles uploads as PHP delivers them (Symfony UploadedFile) without a server error', function () {
    $path = tempnam(sys_get_temp_dir(), 'a05');
    file_put_contents($path, a05JpegWithExif());
    $request = Request::create(A05_URL, 'POST', $this->form, files: [
        'attachments' => [new Symfony\Component\HttpFoundation\File\UploadedFile($path, 'p.jpg', 'image/jpeg', null, true)],
    ], server: [
        'HTTP_AUTHORIZATION' => 'Bearer '.accessTokenFor($this->citizen),
        'HTTP_ACCEPT' => 'application/json',
        'CONTENT_TYPE' => 'multipart/form-data; boundary=a05',
    ]);

    $response = TestResponse::fromBaseResponse(app(Kernel::class)->handle($request));

    // Outside a real HTTP upload PHP's is_uploaded_file() is false, so Laravel reports the item as not uploaded.
    // Before the fix this request crashed with a 500 TypeError. Real HTTP acceptance is in docs/progress.md.
    $response->assertUnprocessable()->assertJsonPath('code', 'validation_failed')->assertJsonValidationErrors(['attachments.0']);
})->group('FR-007');
describe('downloads', function () {
    beforeEach(function () {
        $created = $this->post(A05_URL, $this->form + ['is_anonymous' => '1', 'attachments' => [
            UploadedFile::fake()->createWithContent('a.jpg', a05JpegWithExif()),
        ]], a05Multipart($this->citizen))->assertCreated();
        $this->reportId = $created->json('id');
        $this->attachmentId = $created->json('attachments.0.id');
        $this->link = $created->json('attachments.0.download_url');
        $this->stored = (string) Storage::disk('local')->get((string) ReportAttachment::query()->value('file_url'));
    });

    it('FR-007 FR-010 streams the owner their attachment with no-store and no byte ranges', function () {
        $response = $this->get($this->link, bearer($this->citizen) + ['Range' => 'bytes=0-3'])->assertOk()
            ->assertHeader('Content-Type', 'image/jpeg')->assertHeader('Accept-Ranges', 'none')
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('Content-Disposition', 'attachment; filename="attachment-'.$this->attachmentId.'.jpg"');

        expect($response->streamedContent())->toBe($this->stored)
            ->and($response->headers->get('Cache-Control'))->toContain('no-store')->toContain('private');
    })->group('FR-007', 'FR-010', 'NFR-013', 'NFR-016');

    it('NFR-007 requires a Bearer JWT before the signature is checked', function () {
        $this->getJson($this->link)->assertUnauthorized()->assertJsonPath('code', 'unauthenticated');
    })->group('NFR-007', 'NFR-016');

    it('FR-009 hides another citizen\'s attachment as 404', function () {
        $this->getJson($this->link, bearer(userWithRole(Role::CITIZEN)))->assertNotFound()->assertJsonPath('code', 'not_found');
    })->group('FR-009', 'NFR-007', 'NFR-013');

    it('NFR-016 rejects altered and expired links with 403', function () {
        $this->getJson($this->link.'0', bearer($this->citizen))->assertForbidden()->assertJsonPath('code', 'forbidden');
        $this->travel(AttachmentDownload::LINK_MINUTES * 60 + 1)->seconds();
        $this->getJson($this->link, bearer($this->citizen))->assertForbidden()->assertJsonPath('code', 'forbidden');
    })->group('NFR-016', 'NFR-007');

    it('FR-007 returns 404 when the attachment does not belong to the report in the link', function () {
        $link = AttachmentDownload::link(AttachmentDownload::CITIZEN_ROUTE, (string) Str::uuid(), $this->attachmentId);
        $this->getJson($link, bearer($this->citizen))->assertNotFound();
        $link = AttachmentDownload::link(AttachmentDownload::CITIZEN_ROUTE, $this->reportId, 'not-a-uuid');
        $this->getJson($link, bearer($this->citizen))->assertNotFound();
    })->group('FR-007', 'NFR-013');

    it('FR-023 lets a Dispatcher with report.view download through the operations route', function () {
        $link = AttachmentDownload::link(AttachmentDownload::OPERATIONS_ROUTE, $this->reportId, $this->attachmentId);
        $response = $this->get($link, bearer(userWithRole(Role::DISPATCHER)))->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        expect($response->streamedContent())->toBe($this->stored);

        $this->getJson($link, bearer($this->citizen))->assertForbidden();
        DB::table('role_permissions')->where('role_id', roleIdOf(Role::DISPATCHER))
            ->whereIn('permission_id', DB::table('permissions')->where('code', 'report.view')->select('id'))->delete();
        $this->getJson($link, bearer(userWithRole(Role::DISPATCHER)))->assertForbidden();
    })->group('FR-023', 'NFR-007', 'NFR-016');
});
