<?php

namespace App\Modules\Reporting\Services\Media;

use App\Modules\Reporting\DTOs\PreparedAttachmentData;
use App\Modules\Reporting\Exceptions\InvalidReportMedia;
use Illuminate\Http\UploadedFile;

/** Routes one upload to the image or audio/video checks by its actual bytes (D-23, D-24). */
final readonly class PrepareReportAttachment
{
    private const EXTENSIONS = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'video/mp4' => 'mp4',
        'audio/mp4' => 'm4a',
        'audio/mpeg' => 'mp3',
        'audio/wav' => 'wav',
    ];

    public function __construct(
        private PrepareReportImage $images,
        private InspectReportAudioVideo $audioVideo,
    ) {}

    /** `$probeTimeoutSeconds`: null keeps the 8 s FFprobe default; only audio and video are probed (S8 VAL-1). */
    public function prepare(UploadedFile $file, ?int $probeTimeoutSeconds = null): PreparedAttachmentData
    {
        if (! $file->isValid()) {
            throw new InvalidReportMedia('Invalid upload.');
        }
        $head = @file_get_contents($file->getPathname(), length: 12);
        if ($head === false) {
            throw new InvalidReportMedia('Unreadable upload.');
        }

        if (self::isImage($head)) {
            $image = $this->images->prepare($file);

            return new PreparedAttachmentData('image', $image->mimeType, self::EXTENSIONS[$image->mimeType], strlen($image->bytes), bytes: $image->bytes);
        }

        $media = $this->audioVideo->inspect($file, $probeTimeoutSeconds);
        $extension = self::EXTENSIONS[$media->mimeType] ?? throw new InvalidReportMedia('Unsupported media type.');

        return new PreparedAttachmentData(
            $media->mimeType === 'video/mp4' ? 'video' : 'audio',
            $media->mimeType,
            $extension,
            $media->sizeBytes,
            sourcePath: $file->getPathname(),
        );
    }

    private static function isImage(string $head): bool
    {
        return str_starts_with($head, "\xff\xd8")
            || str_starts_with($head, "\x89PNG\r\n\x1a\n")
            || (str_starts_with($head, 'RIFF') && substr($head, 8, 4) === 'WEBP');
    }
}
