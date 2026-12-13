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
                $table->smallInteger('trend_risk_index')->nullable();
                $table->string('trend_risk_band')->nullable();
                $table->string('trend_index_unavailable_reason')->nullable();
                $table->integer('trend_raw_score')->nullable();
                $table->integer('audited_page_count')->nullable();
                $table->integer('trend_persistence_count')->nullable();
                $table->json('severity_breakdown')->nullable();
                $table->integer('trend_new_issue_count')->nullable();
                $table->integer('trend_resolved_issue_count')->nullable();
                $table->integer('net_issue_delta_30d')->nullable();
            });
        }
    }

    public function down(): void
    {
        foreach (['risk_snapshots', 'property_risk_snapshots'] as $tableName) {
            Schema::table($tableName, function (Blueprint $table): void {
                $table->dropColumn([
                    'trend_risk_index',
                    'trend_risk_band',
                    'trend_index_unavailable_reason',
                    'trend_raw_score',
                    'audited_page_count',
                    'trend_persistence_count',
                    'severity_breakdown',
                    'trend_new_issue_count',
                    'trend_resolved_issue_count',
                    'net_issue_delta_30d',
                ]);
            });
        }
    }
};
