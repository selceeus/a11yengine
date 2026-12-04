<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('scan_journey_steps', function (Blueprint $table): void {
            $table->uuid('uuid')->nullable();
        });

        DB::table('scan_journey_steps')->select('id')->orderBy('id')->chunkById(500, function ($steps): void {
            foreach ($steps as $step) {
                DB::table('scan_journey_steps')
                    ->where('id', $step->id)
                    ->update(['uuid' => (string) Str::uuid()]);
            }
        });

        Schema::table('scan_journey_steps', function (Blueprint $table): void {
            $table->uuid('uuid')->nullable(false)->change();
            $table->unique('uuid');
        });
    }

    public function down(): void
    {
        Schema::table('scan_journey_steps', function (Blueprint $table): void {
            $table->dropUnique(['uuid']);
            $table->dropColumn('uuid');
        });
    }
};
