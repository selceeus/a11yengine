<?php

namespace App\Models;

use App\Enums\ScanJourneyAction;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class ScanJourneyStep extends Model
{
    use HasFactory;

    protected $fillable = [
        'scan_journey_id',
        'position',
        'label',
        'url',
        'action',
        'selector',
        'value',
        'is_sensitive',
        'audit_after',
        'timeout_ms',
    ];

    protected $hidden = ['value'];

    protected static function booted(): void
    {
        static::creating(function (ScanJourneyStep $step): void {
            $step->uuid = (string) Str::uuid();
        });
    }

    protected function casts(): array
    {
        return [
            'position' => 'integer',
            'action' => ScanJourneyAction::class,
            'value' => 'encrypted',
            'is_sensitive' => 'boolean',
            'audit_after' => 'boolean',
            'timeout_ms' => 'integer',
        ];
    }

    public function journey(): BelongsTo
    {
        return $this->belongsTo(ScanJourney::class, 'scan_journey_id');
    }
}
