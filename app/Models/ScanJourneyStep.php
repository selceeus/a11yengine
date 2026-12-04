<?php

namespace App\Models;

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
    ];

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
        ];
    }

    public function journey(): BelongsTo
    {
        return $this->belongsTo(ScanJourney::class, 'scan_journey_id');
    }
}
