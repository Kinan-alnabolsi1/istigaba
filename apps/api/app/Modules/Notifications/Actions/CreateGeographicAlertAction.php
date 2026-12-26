<?php

namespace App\Modules\Notifications\Actions;

use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use App\Modules\Notifications\DTOs\AreaAlertData;
use App\Modules\Notifications\DTOs\CreateAlertData;
use App\Modules\Notifications\Events\AlertCreated;
use App\Modules\Notifications\Jobs\DeliverAreaAlert;
use App\Modules\Notifications\Queries\AreaAlertQuery;
use App\Modules\Settings\Actions\GetAlertLimitsAction;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final readonly class CreateGeographicAlertAction
{
    public function __construct(private AreaAlertQuery $alerts, private RecordAuditEntryAction $audit, private GetAlertLimitsAction $limits) {}

    /** @return array{alert:AreaAlertData,recipient_count:int} */
    public function handle(CreateAlertData $input, string $actor): array
    {
        return DB::transaction(function () use ($input, $actor): array {
            $limits = $this->limits->handle();
            if ($input->radius > $limits['radius']) {
                throw ValidationException::withMessages(['radius_m' => [(string) trans('validation.max.numeric', ['attribute' => 'radius_m', 'max' => $limits['radius']])]]);
            }
            $at = CarbonImmutable::now();
            $id = $this->alerts->insert($input, $actor, $at);
            $users = $this->alerts->recipients($input, $at, $limits['minutes']);
            $count = count($users);
            $this->audit->handle(new AuditEntryData(AuditAction::AlertSend, 'geographic_alert', $id, $actor, newValue: ['recipient_count' => $count, 'radius_m' => $input->radius]));
            foreach (array_chunk($users, 100) as $chunk) {
                DB::afterCommit(static fn () => DeliverAreaAlert::dispatch($id, $chunk)->onQueue('alerts'));
            }
            event(new AlertCreated($id));

            return ['alert' => $this->alerts->one($id, true), 'recipient_count' => $count];
        });
    }
}
