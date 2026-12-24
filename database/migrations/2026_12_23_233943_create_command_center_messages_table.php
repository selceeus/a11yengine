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
        Schema::create('command_center_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('command_center_conversation_id')->constrained()->cascadeOnDelete();
            $table->string('role', 20);
            $table->string('status', 20);
            $table->text('content')->nullable();
            $table->json('sources')->nullable();
            $table->timestamps();
            $table->index(['command_center_conversation_id', 'status']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('command_center_messages');
    }
};
