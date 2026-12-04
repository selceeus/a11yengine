<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class SharedLink extends Model
{
    /** @use HasFactory<\Database\Factories\SharedLinkFactory> */
    use HasFactory;

    protected $fillable = [
        'agency_id',
        'property_id',
        'shareable_type',
        'shareable_id',
        'token_hash',
        'expires_at',
        'revoked_at',
        'password_hash',
        'created_by',
        'max_views',
        'view_count',
        'last_viewed_at',
    ];

    protected $hidden = [
        'token_hash',
        'password_hash',
    ];

    protected function casts(): array
    {
        return [
            'expires_at' => 'datetime',
            'revoked_at' => 'datetime',
            'last_viewed_at' => 'datetime',
            'max_views' => 'integer',
            'view_count' => 'integer',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function shareable(): MorphTo
    {
        return $this->morphTo();
    }
}
