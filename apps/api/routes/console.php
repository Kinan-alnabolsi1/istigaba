<?php

use App\Modules\AiDrafts\Actions\PurgeExpiredAiDraftsAction;
use App\Modules\Notifications\Actions\PurgeReadNotificationsAction;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

// Retention (CLAUDE.md §4, S6-D16): read notifications older than the configured days.
Artisan::command('notifications:purge-read', function (PurgeReadNotificationsAction $action) {
    $this->info('Purged '.$action->handle().' read notifications.');
})->purpose('Delete read notifications past the retention period');

Schedule::command('notifications:purge-read')->dailyAt('03:15')->withoutOverlapping();

// S8 R-PURGE (docs/plans/S8.md §3.10): expired unconfirmed AI drafts, every 30 minutes, 10-minute budget.
Artisan::command('ai-drafts:purge', function (PurgeExpiredAiDraftsAction $action) {
    $this->info('Purged '.$action->handle().' expired AI drafts.');
})->purpose('Delete AI drafts whose retention time has passed');
