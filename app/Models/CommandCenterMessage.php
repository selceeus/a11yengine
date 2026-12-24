<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CommandCenterMessage extends Model
{
    protected $fillable = ['role', 'status', 'content', 'sources'];

    protected function casts(): array
    {
        return ['sources' => 'array'];
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(CommandCenterConversation::class, 'command_center_conversation_id');
    }
}
