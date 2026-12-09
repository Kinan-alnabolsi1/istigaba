<?php

use App\Modules\Reporting\DTOs\PreparedReportImageData;
use App\Modules\Reporting\Exceptions\InvalidReportMedia;
use App\Modules\Reporting\Services\Media\PrepareReportImage;
use Illuminate\Http\UploadedFile;

function a04Image(string $format, bool $progressive = false): string
{
    $image = imagecreatetruecolor(17, 11);
    imagealphablending($image, false);
    imagesavealpha($image, true);
    for ($y = 0; $y < 11; $y++) {
        for ($x = 0; $x < 17; $x++) {
            imagesetpixel($image, $x, $y, imagecolorallocatealpha($image, $x * 11, $y * 23, ($x + $y) * 7, ($x + $y) % 128));
        }
    }
    imageinterlace($image, $progressive);
    ob_start();
    match ($format) {
        'jpeg' => imagejpeg($image),
        'png' => imagepng($image),
        'webp' => imagewebp($image, quality: IMG_WEBP_LOSSLESS),
    };

    return (string) ob_get_clean();
}

function a04Tiff(int $orientation): string
{
    return 'II'.pack('vVv', 42, 8, 2).pack('vvVvv', 274, 3, 1, $orientation, 0)
        .pack('vvVV', 34853, 4, 1, 38).pack('Vv', 0, 0);
}

function a04JpegTag(int $marker, string $data): string
{
    return "\xff".chr($marker).pack('n', strlen($data) + 2).$data;
}

function a04PngChunk(string $kind, string $data): string
{
    return pack('N', strlen($data)).$kind.$data.hash('crc32b', $kind.$data, true);
}

function a04RiffChunk(string $kind, string $data): string
{
    return $kind.pack('V', strlen($data)).$data.(strlen($data) % 2 ? "\0" : '');
}

function a04Riff(string $chunks): string
{
    return 'RIFF'.pack('V', strlen($chunks) + 4).'WEBP'.$chunks;
}

function a04Prepare(string $bytes): PreparedReportImageData
{
    $file = UploadedFile::fake()->createWithContent('supplied-name.txt', $bytes)->mimeType('text/plain');

    return app(PrepareReportImage::class)->prepare($file);
}

it('FR-007 strips all JPEG EXIF orientations and accepts an unrotated original raster', function (int $orientation) {
    $bytes = a04Image('jpeg');
    $comment = strpos($bytes, "\xff\xfe");
    $commentSize = unpack('n', $bytes, $comment + 2)[1];
    $clean = substr_replace($bytes, '', $comment, $commentSize + 2);
    $metadata = a04JpegTag(0xE1, "Exif\0\0".a04Tiff($orientation)).a04JpegTag(0xFE, 'private-comment');
    $result = a04Prepare(substr_replace($clean, $metadata, 2, 0));

    expect($result->bytes)->toBe($clean)
        ->and($result->mimeType)->toBe('image/jpeg')
        ->and([$result->width, $result->height])->toBe([17, 11]);
})->with(range(1, 8))->group('FR-007', 'NFR-012');

it('NFR-012 strips progressive JPEG EXIF between scans without changing the decoded raster', function () {
    $source = a04Image('jpeg', progressive: true);
    $firstScan = strpos($source, "\xff\xda");
    $secondScan = strpos($source, "\xff\xda", $firstScan + 2);
    expect($secondScan)->not->toBeFalse();
    $withExif = substr_replace($source, a04JpegTag(0xE1, "Exif\0\0".a04Tiff(7)), $secondScan, 0);
    $result = a04Prepare($withExif);
    $expected = imagecreatefromstring($source);
    $actual = imagecreatefromstring($result->bytes);

    expect($result->bytes)->not->toContain("Exif\0\0");
    for ($y = 0; $y < 11; $y++) {
        for ($x = 0; $x < 17; $x++) {
            expect(imagecolorat($actual, $x, $y))->toBe(imagecolorat($expected, $x, $y));
        }
    }
})->group('FR-007', 'NFR-012');

it('FR-007 accepts a valid JPEG at the exact original byte limit after removing metadata', function () {
    $original = a04Image('jpeg');
    $left = PrepareReportImage::MAX_BYTES - strlen($original);
    $metadata = '';
    while ($left > 0) {
        $size = $left > 65000 ? 64000 : $left;
        $metadata .= a04JpegTag(0xE1, str_repeat('x', $size - 4));
        $left -= $size;
    }
    $input = substr_replace($original, $metadata, 2, 0);

    expect(strlen($input))->toBe(PrepareReportImage::MAX_BYTES)
        ->and(a04Prepare($input)->width)->toBe(17);
})->group('FR-007', 'NFR-013');

it('NFR-012 strips PNG EXIF and text and preserves image and color chunks byte for byte', function () {
    $clean = a04Image('png');
    $idat = strpos($clean, 'IDAT') - 4;
    $color = a04PngChunk('sRGB', "\0");
    $private = a04PngChunk('eXIf', a04Tiff(6)).a04PngChunk('tEXt', "Author\0private").a04PngChunk('vpAg', 'private');
    $result = a04Prepare(substr_replace($clean, $color.$private, $idat, 0));

    expect($result->bytes)->toBe(substr_replace($clean, $color, $idat, 0))
        ->and($result->mimeType)->toBe('image/png')
        ->and([$result->width, $result->height])->toBe([17, 11]);
})->group('FR-007', 'NFR-012');

it('NFR-012 strips WebP EXIF and XMP and retains the coded alpha image unchanged', function () {
    $clean = a04Image('webp');
    $canvas = "\0\0\0\x10\0\0\x0a\0\0";
    $plain = a04RiffChunk('VP8X', "\x10".$canvas).substr($clean, 12);
    $tagged = a04RiffChunk('VP8X', "\x1c".$canvas).substr($clean, 12)
        .a04RiffChunk('EXIF', a04Tiff(8)).a04RiffChunk('XMP ', 'private');
    $result = a04Prepare(a04Riff($tagged));

    expect($result->bytes)->toBe(a04Riff($plain))
        ->and($result->mimeType)->toBe('image/webp')
        ->and([$result->width, $result->height])->toBe([17, 11]);
})->group('FR-007', 'NFR-012');

it('FR-007 rejects unsupported, oversized, structurally invalid and corrupt images', function (string $case) {
    $png = a04Image('png');
    $jpeg = a04Image('jpeg');
    $webp = a04Image('webp');
    $invalid = match ($case) {
        'spoofed' => '%PDF-1.7',
        'oversized' => $jpeg.str_repeat('a', 10485761 - strlen($jpeg)),
        'png crc' => substr_replace($png, "\0\0\0\0", -4),
        'png data' => substr($png, 0, strpos($png, 'IDAT') - 4).a04PngChunk('IDAT', 'broken').a04PngChunk('IEND', ''),
        'png truncated' => substr($png, 0, -6),
        'webp riff' => substr_replace($webp, pack('V', 8), 4, 4),
        'webp image' => a04Riff(a04RiffChunk('VP8L', "\x2f\x10\x80\x02\x10")),
        'webp truncated' => substr($webp, 0, -1),
        'jpeg marker' => substr_replace($jpeg, "\xff\xe1\x00\x01", 2, 0),
        'jpeg truncated' => substr($jpeg, 0, -2),
    };

    expect(fn () => a04Prepare($invalid))->toThrow(InvalidReportMedia::class);
})->with(['spoofed', 'oversized', 'png crc', 'png data', 'png truncated', 'webp riff', 'webp image', 'webp truncated', 'jpeg marker', 'jpeg truncated'])
    ->group('FR-007', 'NFR-013');
