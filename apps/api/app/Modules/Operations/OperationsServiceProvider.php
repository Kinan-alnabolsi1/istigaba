<?php

namespace App\Modules\Operations;

use App\Modules\Operations\Listeners\BroadcastReportCreated;
use App\Modules\Reporting\Events\ReportCreated;
use App\Support\Modules\ModuleServiceProvider;
use Illuminate\Support\Facades\Event;

final class OperationsServiceProvider extends ModuleServiceProvider
{
    protected function modulePath(): string
    {
        return __DIR__;
    }

    public function boot(): void
    {
        parent::boot();
        Event::listen(ReportCreated::class, BroadcastReportCreated::class);
    }
}
