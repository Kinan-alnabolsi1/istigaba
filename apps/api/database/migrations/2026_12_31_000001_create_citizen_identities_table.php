<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('citizen_identities', function (Blueprint $table) {
            $table->uuid('user_id')->primary();
            $table->foreign('user_id')->references('id')->on('users');
            $table->timestampTz('email_verified_at');
            $table->text('portrait')->nullable();
            $table->text('id_front');
            $table->text('id_back');
            $table->string('review_status', 16)->default('pending');
            $table->foreignUuid('reviewed_by')->nullable()->constrained('users');
            $table->timestampTz('reviewed_at')->nullable();
            $table->timestampTz('submitted_at')->useCurrent();
            $table->integer('revision')->default(1);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('citizen_identities');
    }
};
