<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InsightMessage extends Model
{
    protected $fillable = ['role', 'status', 'content', 'sources'];

    protected function casts(): array
    {
        return ['sources' => 'array'];
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(InsightConversation::class, 'insight_conversation_id');
    }
}
