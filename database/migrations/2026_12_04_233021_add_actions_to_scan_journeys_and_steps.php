<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('scan_journeys', function (Blueprint $table): void {
            $table->timestamp('actions_acknowledged_at')->nullable();
        });

        Schema::table('scan_journey_steps', function (Blueprint $table): void {
            $table->string('url', 2048)->nullable()->change();
            $table->string('action')->default('visit');
            $table->text('selector')->nullable();
            $table->text('value')->nullable();
            $table->boolean('is_sensitive')->default(false);
            $table->boolean('audit_after')->default(true);
            $table->unsignedInteger('timeout_ms')->default(10000);
        });
    }

    public function down(): void
    {
        if (DB::table('scan_journey_steps')->whereNull('url')->orWhere('action', '!=', 'visit')->exists()) {
            throw new RuntimeException('Cannot roll back journey actions while interactive or URL-less steps exist.');
        }

        Schema::table('scan_journey_steps', function (Blueprint $table): void {
            $table->dropColumn(['action', 'selector', 'value', 'is_sensitive', 'audit_after', 'timeout_ms']);
        });

        Schema::table('scan_journey_steps', function (Blueprint $table): void {
            $table->string('url', 2048)->nullable(false)->change();
        });

        Schema::table('scan_journeys', function (Blueprint $table): void {
            $table->dropColumn('actions_acknowledged_at');
        });
    }
};
