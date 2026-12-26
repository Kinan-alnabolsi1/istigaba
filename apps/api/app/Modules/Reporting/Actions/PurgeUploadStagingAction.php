<?php

namespace App\Modules\Reporting\Actions;

use FilesystemIterator;
use RuntimeException;

final class PurgeUploadStagingAction
{
    public function handle(): int
    {
        $root = (string) config('report-media.staging');
        if (! is_dir($root) || is_link($root)) {
            return 0;
        }

        $cutoff = now()->subHour()->getTimestamp();
        $deleted = 0;
        foreach (new FilesystemIterator($root) as $file) {
            if (! preg_match('/\A[a-f0-9]{32}\.probe\z/', $file->getFilename()) || $file->isLink() || ! $file->isFile()) {
                continue;
            }

            // A probe might finish between enumeration and open. Never create a file here.
            $path = $file->getPathname();
            $stream = @fopen($path, 'rb');
            if ($stream === false) {
                continue;
            }
            try {
                if (! flock($stream, LOCK_EX | LOCK_NB)) {
                    continue;
                }
                $stat = fstat($stream);
                if ($stat === false || $stat['mtime'] >= $cutoff) {
                    continue;
                }
                if (! @unlink($path)) {
                    throw new RuntimeException('Could not remove abandoned upload staging.');
                }
                $deleted++;
            } finally {
                fclose($stream);
            }
        }

        return $deleted;
    }
}
