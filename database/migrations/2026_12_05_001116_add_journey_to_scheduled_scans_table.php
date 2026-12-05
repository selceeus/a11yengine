<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('scheduled_scans', function (Blueprint $table): void {
            $table->foreignId('scan_journey_id')->nullable()->constrained()->nullOnDelete();
            $table->char('journey_fingerprint', 64)->nullable();
            $table->string('pause_reason')->nullable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (DB::table('scheduled_scans')->whereNotNull('scan_journey_id')->orWhereNotNull('journey_fingerprint')->exists()) {
            throw new RuntimeException('Cannot roll back scheduled journey support while journey schedules exist.');
        }

        Schema::table('scheduled_scans', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('scan_journey_id');
            $table->dropColumn(['journey_fingerprint', 'pause_reason']);
        });
    }
};
