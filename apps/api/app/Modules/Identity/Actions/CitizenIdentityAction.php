<?php

namespace App\Modules\Identity\Actions;

use App\Modules\Audit\Actions\RecordAuditEntryAction;
use App\Modules\Audit\DTOs\AuditEntryData;
use App\Modules\Audit\Enums\AuditAction;
use App\Modules\Identity\Models\User;
use App\Modules\Identity\Services\CitizenImage;
use Illuminate\Support\Facades\DB;

final readonly class CitizenIdentityAction
{
    public function __construct(private RecordAuditEntryAction $audit) {}

    /** @return array<string,mixed> */
    public function profile(string $userId): array
    {
        $row = DB::table('citizen_identities')->where('user_id', $userId)->first(['review_status', 'portrait', 'revision']);

        return ['status' => $row->review_status ?? 'legacy', 'revision' => $row->revision ?? 0, 'portrait' => CitizenImage::read($row->portrait ?? null)];
    }

    /** @return array<string,mixed> */
    public function reviewFile(string $userId, string $actor): array
    {
        $row = DB::table('citizen_identities')->where('user_id', $userId)->first();
        abort_unless($row !== null, 404);
        $this->record(AuditAction::CitizenDocumentsView, $actor, $userId, $row->revision);

        return [
            'status' => $row->review_status, 'revision' => $row->revision,
            'id_front' => CitizenImage::read($row->id_front),
            'id_back' => CitizenImage::read($row->id_back),
            'portrait' => CitizenImage::read($row->portrait),
        ];
    }

    public function decide(string $userId, string $actor, int $revision, string $decision): void
    {
        DB::transaction(function () use ($userId, $actor, $revision, $decision): void {
            $row = DB::table('citizen_identities')->where('user_id', $userId)->lockForUpdate()->first();
            abort_unless($row !== null, 404);
            abort_if($row->revision !== $revision || $row->review_status !== 'pending', 409);
            DB::table('citizen_identities')->where('user_id', $userId)->update([
                'review_status' => $decision, 'reviewed_by' => $actor, 'reviewed_at' => now(),
            ]);
            $this->record(AuditAction::CitizenDocumentsReview, $actor, $userId, $revision, $decision);
        });
    }

    public function replace(string $userId, int $revision, string $front, string $back): void
    {
        $changed = DB::table('citizen_identities')->where('user_id', $userId)->where('review_status', 'rejected')
            ->where('revision', $revision)->update([
                'id_front' => CitizenImage::seal($front, 'id_front'),
                'id_back' => CitizenImage::seal($back, 'id_back'),
                'review_status' => 'pending', 'revision' => $revision + 1, 'submitted_at' => now(),
                'reviewed_at' => null, 'reviewed_by' => null,
            ]);
        abort_unless($changed === 1, 409);
    }

    /** @return array<string,mixed> */
    public function identifiedProfile(string $userId): array
    {
        $user = User::query()->findOrFail($userId);

        return $this->profile($userId) + ['full_name' => $user->full_name, 'phone' => $user->phone];
    }

    private function record(AuditAction $action, string $actor, string $userId, int $revision, ?string $decision = null): void
    {
        $this->audit->handle(new AuditEntryData(action: $action, entityType: 'user', entityId: $userId, actorId: $actor,
            newValue: array_filter(['revision' => $revision, 'decision' => $decision])));
    }
}
