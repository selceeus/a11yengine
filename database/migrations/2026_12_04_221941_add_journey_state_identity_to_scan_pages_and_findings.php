<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('scan_pages', function (Blueprint $table): void {
            $table->uuid('journey_step_key')->nullable();
            $table->unsignedSmallInteger('journey_step_position')->nullable();
            $table->string('journey_step_label')->nullable();
            $table->unique(['scan_id', 'journey_step_key']);
        });

        Schema::table('findings', function (Blueprint $table): void {
            $table->foreignId('scan_page_id')->nullable()->constrained()->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('findings', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('scan_page_id');
        });

        Schema::table('scan_pages', function (Blueprint $table): void {
            $table->dropUnique(['scan_id', 'journey_step_key']);
            $table->dropColumn(['journey_step_key', 'journey_step_position', 'journey_step_label']);
        });
    }
};
