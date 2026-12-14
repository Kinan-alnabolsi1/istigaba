<?php

namespace App\Modules\AiDrafts\Models;

use App\Modules\AiDrafts\Enums\AiDraftStatus;
use App\Modules\AiDrafts\Enums\InputMode;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;

/**
 * An AI draft (`ai_extractions`). Not a report until the citizen confirms it (H5).
 *
 * Only citizen edits are fillable. `status` changes only through AiDraftTransitions in the draft Actions;
 * `expires_at` is written only by those Actions with the database clock (R-WRITE); the model versions
 * only on create. The table has no `updated_at`.
 *
 * @property string $id
 * @property string $user_id
 * @property string|null $report_id
 * @property InputMode $input_mode
 * @property string|null $input_text
 * @property int|null $extracted_type_id
 * @property string|null $extracted_severity
 * @property string|null $extracted_location_text
 * @property string|null $extracted_description
 * @property bool $is_anonymous
 * @property AiDraftStatus $status
 * @property CarbonImmutable|null $confirmed_at
 * @property CarbonImmutable $created_at
 * @property string|null $stt_model_version
 * @property string|null $nlp_model_version
 * @property CarbonImmutable|null $expires_at
 */
final class AiDraft extends Model
{
    protected $table = 'ai_extractions';

    protected $keyType = 'string';

    public $incrementing = false;

    public $timestamps = false;

    protected $fillable = [
        'extracted_type_id',
        'extracted_severity',
        'extracted_location_text',
        'extracted_description',
        'is_anonymous',
    ];

    protected function casts(): array
    {
        return [
            'input_mode' => InputMode::class,
            'status' => AiDraftStatus::class,
            'is_anonymous' => 'boolean',
            'extracted_type_id' => 'integer',
            'confirmed_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
            'expires_at' => 'immutable_datetime',
        ];
    }
}
