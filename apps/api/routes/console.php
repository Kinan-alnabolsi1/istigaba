<?php

use App\Modules\Notifications\Actions\PurgeReadNotificationsAction;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

// Retention (CLAUDE.md §4, S6-D16): read notifications older than the configured days.
Artisan::command('notifications:purge-read', function (PurgeReadNotificationsAction $action) {
    $this->info('Purged '.$action->handle().' read notifications.');
})->purpose('Delete read notifications past the retention period');

Schedule::command('notifications:purge-read')->dailyAt('03:15')->withoutOverlapping();
