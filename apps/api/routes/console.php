<?php

use App\Modules\AiDrafts\Actions\CheckAiDraftPurgeHealthAction;
use App\Modules\AiDrafts\Actions\PurgeExpiredAiDraftsAction;
use App\Modules\Identity\Actions\PurgeRefreshTokensAction;
use App\Modules\Notifications\Actions\PurgeReadNotificationsAction;
use App\Modules\Reporting\Actions\PurgeUploadStagingAction;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schedule;

Artisan::command('refresh-tokens:purge', function (PurgeRefreshTokensAction $action) {
    $this->info('Purged '.$action->handle().' refresh tokens.');
})->purpose('Remove refresh tokens expired or revoked for over 30 days');

Schedule::command('refresh-tokens:purge')->dailyAt('03:05')->withoutOverlapping();

Artisan::command('uploads:purge-staging', function (PurgeUploadStagingAction $action) {
    $this->info('Purged '.$action->handle().' staged uploads.');
})->purpose('Remove abandoned media probe inputs');

Schedule::command('uploads:purge-staging')->everyFifteenMinutes()->withoutOverlapping();

// Retention (CLAUDE.md §4, S6-D16): read notifications older than the configured days.
Artisan::command('notifications:purge-read', function (PurgeReadNotificationsAction $action) {
    $this->info('Purged '.$action->handle().' read notifications.');
})->purpose('Delete read notifications past the retention period');

Schedule::command('notifications:purge-read')->dailyAt('03:15')->withoutOverlapping();

// S8 R-PURGE (docs/plans/S8.md §3.10): expired unconfirmed AI drafts, every 30 minutes, 10-minute budget.
Artisan::command('ai-drafts:purge', function (PurgeExpiredAiDraftsAction $action) {
    $this->info('Purged '.$action->handle().' expired AI drafts.');
})->purpose('Delete AI drafts whose retention time has passed');

// S8 R-MON: purge health every 5 minutes. Log line only (no Sentry, CLAUDE.md §11): routing these levels to a person,
// and alerting when no line appears for 15 minutes, are production log-monitoring requirements (U-10).
Artisan::command('ai-drafts:purge-health', function (CheckAiDraftPurgeHealthAction $action) {
    $health = $action->handle();
    $level = match ($health->status) {
        'BREACH' => 'error',
        'CRITICAL' => 'critical',
        'WARNING' => 'warning',
        default => 'info',
    };
    Log::{$level}('ai_drafts.purge.health', [
        'status' => $health->status,
        'oldest_eligible_age_s' => $health->oldestEligibleAgeSeconds,
        'heartbeat_age_s' => $health->heartbeatAgeSeconds,
        'eligible_count' => $health->eligibleCount,
    ]);
    $this->info("AI draft purge health: {$health->status}");
})->purpose('Report the AI draft purge health (R-MON)');

// Registered before the purge: both are due at :00 and :30 and schedule:run starts events in order, so the
// check never waits behind a purge. The purge runs in the background with a 20-minute mutex (not the 24 h
// default), so a killed run can't block later ones for a day.
Schedule::command('ai-drafts:purge-health')->everyFiveMinutes()->withoutOverlapping(10);
Schedule::command('ai-drafts:purge')->everyThirtyMinutes()->withoutOverlapping(20)->runInBackground();
