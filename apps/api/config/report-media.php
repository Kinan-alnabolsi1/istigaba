<?php

return [
    // Separate from the private disk containing permanent report and Field attachments.
    'staging' => storage_path('app/probe-staging'),

    // FFprobe executable used to measure uploaded audio/video (S3 A04). Defaults to `ffprobe` on PATH.
    'ffprobe' => env('REPORT_MEDIA_FFPROBE_PATH', 'ffprobe'),
];
