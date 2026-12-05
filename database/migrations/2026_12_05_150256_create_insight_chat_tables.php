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
        Schema::create('insight_conversations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('agency_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('property_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('title', 100);
            $table->timestamps();
            $table->index(['agency_id', 'user_id', 'updated_at']);
        });

        Schema::create('insight_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('insight_conversation_id')->constrained()->cascadeOnDelete();
            $table->string('role', 20);
            $table->string('status', 20);
            $table->text('content')->nullable();
            $table->json('sources')->nullable();
            $table->timestamps();
            $table->index(['insight_conversation_id', 'status']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('insight_messages');
        Schema::dropIfExists('insight_conversations');
    }
};
