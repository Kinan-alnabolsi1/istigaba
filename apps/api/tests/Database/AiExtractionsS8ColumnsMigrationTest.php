<?php

use App\Modules\Identity\Models\Role;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

uses(RefreshDatabase::class);

beforeEach(fn () => seedIdentity());

/** The S8 A2 migration (plan §3.5), loaded from its file so up() and down() can be exercised directly. */
function s8AiColumnsMigration(): Migration
{
    $files = glob(database_path('migrations/*_add_s8_columns_to_ai_extractions.php')) ?: [];
    expect($files)->toHaveCount(1);

    return require $files[0];
}

/** @return array<string, object{data_type: string, is_nullable: string, character_maximum_length: int|null}> */
function s8AiColumns(): array
{
    $rows = DB::select(
        "SELECT column_name, data_type, is_nullable, character_maximum_length FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'ai_extractions'
           AND column_name IN ('stt_model_version', 'nlp_model_version', 'expires_at')",
    );

    $columns = [];
    foreach ($rows as $row) {
        $columns[$row->column_name] = $row;
    }

    return $columns;
}

function s8ExpiresAtIndexExists(): bool
{
    return (bool) DB::scalar(
        "SELECT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'ai_extractions' AND indexname = 'ai_extractions_expires_at_index')",
    );
}

function s8InsertDraft(string $status, string $createdAt): string
{
    $userId = userWithRole(Role::CITIZEN)->id;

    return (string) DB::scalar(
        "INSERT INTO ai_extractions (user_id, input_mode, input_text, status, created_at)
         VALUES (?, 'text', 'x', ?::extraction_status, ?::timestamptz) RETURNING id",
        [$userId, $status, $createdAt],
    );
}

it('FR-015 FR-016 adds the two model-version columns and expires_at as nullable columns with an index', function () {
    $columns = s8AiColumns();

    expect(array_keys($columns))->toEqualCanonicalizing(['stt_model_version', 'nlp_model_version', 'expires_at']);
    expect($columns['stt_model_version']->data_type)->toBe('character varying')
        ->and($columns['stt_model_version']->character_maximum_length)->toBe(128)
        ->and($columns['nlp_model_version']->data_type)->toBe('character varying')
        ->and($columns['nlp_model_version']->character_maximum_length)->toBe(128)
        ->and($columns['expires_at']->data_type)->toBe('timestamp with time zone');
    foreach ($columns as $column) {
        expect($column->is_nullable)->toBe('YES');
    }
    expect(s8ExpiresAtIndexExists())->toBeTrue();
})->group('FR-015', 'FR-016');

it('FR-015 FR-016 down() drops exactly the three columns and the index, and up() restores them', function () {
    $migration = s8AiColumnsMigration();

    $migration->down();
    expect(s8AiColumns())->toBe([])
        ->and(s8ExpiresAtIndexExists())->toBeFalse()
        ->and(Schema::hasColumns('ai_extractions', ['id', 'input_text', 'status', 'confirmed_at', 'created_at']))->toBeTrue();

    $migration->up();
    expect(array_keys(s8AiColumns()))->toEqualCanonicalizing(['stt_model_version', 'nlp_model_version', 'expires_at'])
        ->and(s8ExpiresAtIndexExists())->toBeTrue();
})->group('FR-015', 'FR-016');

it('FR-016 the backfill sets expires_at to created_at plus 168 hours on non-confirmed rows only', function () {
    $migration = s8AiColumnsMigration();
    $migration->down();

    $created = '2026-12-01T10:00:00Z';
    $pending = s8InsertDraft('pending_review', $created);
    $edited = s8InsertDraft('edited', $created);
    $cancelled = s8InsertDraft('cancelled', $created);
    $confirmed = s8InsertDraft('confirmed', $created);

    $migration->up();

    $expected = '2026-12-08 10:00:00+00';
    foreach ([$pending, $edited, $cancelled] as $id) {
        expect(DB::scalar("SELECT to_char(expires_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') || '+00' FROM ai_extractions WHERE id = ?", [$id]))
            ->toBe($expected);
    }
    expect(DB::scalar('SELECT expires_at FROM ai_extractions WHERE id = ?', [$confirmed]))->toBeNull();
    expect(DB::scalar('SELECT count(*) FROM ai_extractions WHERE stt_model_version IS NOT NULL OR nlp_model_version IS NOT NULL'))->toBe(0);
})->group('FR-016');
