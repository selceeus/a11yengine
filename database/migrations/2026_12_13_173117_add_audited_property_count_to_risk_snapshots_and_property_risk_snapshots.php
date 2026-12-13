<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['risk_snapshots', 'property_risk_snapshots'] as $tableName) {
            Schema::table($tableName, function (Blueprint $table): void {
                $table->integer('audited_property_count')->nullable();
            });
        }
    }

    public function down(): void
    {
        foreach (['risk_snapshots', 'property_risk_snapshots'] as $tableName) {
            Schema::table($tableName, function (Blueprint $table): void {
                $table->dropColumn('audited_property_count');
            });
        }
    }
};
