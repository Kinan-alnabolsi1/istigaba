<?php

namespace App\Modules\Reporting\Services\Media;

use App\Modules\Reporting\DTOs\PreparedReportImageData;
use App\Modules\Reporting\Exceptions\InvalidReportMedia;
use Illuminate\Http\UploadedFile;
use RuntimeException;

final class PrepareReportImage
{
    public const MAX_BYTES = 10 * 1024 * 1024;

    // A compressed input under 10 MiB can expand far beyond the worker budget.
    public const MAX_DECODE_PIXELS = 16 * 1024 * 1024;

    public function prepare(UploadedFile $file): PreparedReportImageData
    {
        if (! $file->isValid()) {
            throw new InvalidReportMedia('Invalid image upload.');
        }

        // Read at most one byte beyond the limit. The client name and MIME are irrelevant.
        $input = @file_get_contents($file->getPathname(), length: self::MAX_BYTES + 1);
        if ($input === false || $input === '' || strlen($input) > self::MAX_BYTES) {
            throw new InvalidReportMedia('Invalid original image size.');
        }

        [$bytes, $mime] = match (true) {
            str_starts_with($input, "\xff\xd8") => [JpegMetadata::strip($input), 'image/jpeg'],
            str_starts_with($input, "\x89PNG\r\n\x1a\n") => [PngMetadata::strip($input), 'image/png'],
            str_starts_with($input, 'RIFF') && substr($input, 8, 4) === 'WEBP' => [WebpMetadata::strip($input), 'image/webp'],
            default => throw new InvalidReportMedia('Unsupported image format.'),
        };

        // Neither a qualified lossless transformer nor a qualified high-quality encoder is
        // configured. The owner-approved fallback preserves the coded raster and removes Orientation.
        if (strlen($bytes) > self::MAX_BYTES) {
            throw new InvalidReportMedia('Invalid processed image size.');
        }

        return $this->verifyDecode($bytes, $mime);
    }

    private function verifyDecode(string $bytes, string $mime): PreparedReportImageData
    {
        if (! function_exists('imagecreatefromstring')) {
            throw new RuntimeException('The report image decoder is unavailable.');
        }

        $jpegWarnings = ini_set('gd.jpeg_ignore_warning', '0');
        if ($jpegWarnings === false) {
            throw new RuntimeException('The report image decoder must reject JPEG warnings.');
        }

        set_error_handler(static fn (): never => throw new InvalidReportMedia('Corrupt image data.'), E_WARNING | E_NOTICE);
        try {
            $header = getimagesizefromstring($bytes);
            if ($header === false || $header['mime'] !== $mime || $header[0] < 1 || $header[1] < 1
                || $header[0] > intdiv(self::MAX_DECODE_PIXELS, $header[1])) {
                throw new InvalidReportMedia('Invalid image dimensions or decode budget exceeded.');
            }

            $decoded = imagecreatefromstring($bytes);
            if ($decoded === false || imagesx($decoded) !== $header[0] || imagesy($decoded) !== $header[1]) {
                throw new InvalidReportMedia('Corrupt image data.');
            }

            return new PreparedReportImageData($bytes, $mime, $header[0], $header[1]);
        } finally {
            restore_error_handler();
            ini_set('gd.jpeg_ignore_warning', $jpegWarnings);
        }
    }
}
