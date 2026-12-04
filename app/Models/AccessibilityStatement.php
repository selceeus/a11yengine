<?php

namespace App\Models;

use App\Models\Scopes\TenantScope;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AccessibilityStatement extends Model
{
    /** @use HasFactory<\Database\Factories\AccessibilityStatementFactory> */
    use HasFactory;

    protected $fillable = [
        'agency_id',
        'property_id',
        'commitment',
        'known_limitations',
        'feedback_email',
        'feedback_url',
        'assessment_approach',
        'assessment_date',
    ];

    protected static function booted(): void
    {
        static::addGlobalScope(new TenantScope);
    }

    protected function casts(): array
    {
        return [
            'assessment_date' => 'date',
        ];
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }
}
