<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
| S8 A2 (docs/plans/S8.md §3.5; decisions Q1 and R-CLOCK option C, both approved 2026-12-14).
| Additive only: three nullable columns and one index on ai_extractions (DBML section 3).
| - stt_model_version / nlp_model_version: internal, never in any API response.
| - expires_at: retention eligibility time, written only by the citizen draft Actions (R-WRITE).
| Backfill: non-confirmed rows get created_at + 168 hours (none expected); confirmed rows stay NULL.
*/
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_extractions', function (Blueprint $table) {
            $table->string('stt_model_version', 128)->nullable();
            $table->string('nlp_model_version', 128)->nullable();
            $table->timestampTz('expires_at')->nullable();
            $table->index('expires_at', 'ai_extractions_expires_at_index');
        });

        DB::statement(
            "UPDATE ai_extractions SET expires_at = created_at + interval '168 hours'
             WHERE status <> 'confirmed' AND expires_at IS NULL",
        );
    }

    public function down(): void
    {
        Schema::table('ai_extractions', function (Blueprint $table) {
            $table->dropIndex('ai_extractions_expires_at_index');
            $table->dropColumn(['stt_model_version', 'nlp_model_version', 'expires_at']);
        });
    }
};
