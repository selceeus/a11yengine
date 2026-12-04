<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('conformance_report_criteria', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conformance_report_id')->constrained()->cascadeOnDelete();
            $table->string('criterion', 16);
            $table->string('level', 2);
            $table->string('title');
            $table->string('conformance', 24)->default('not_evaluated');
            $table->text('remarks')->nullable();
            $table->boolean('auto_suggested')->default(true);
            $table->unsignedSmallInteger('issue_count')->default(0);
            $table->unsignedSmallInteger('affected_page_count')->default(0);
            $table->foreignId('overridden_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['conformance_report_id', 'criterion']);
            $table->index(['conformance_report_id', 'level']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('conformance_report_criteria');
    }
};
