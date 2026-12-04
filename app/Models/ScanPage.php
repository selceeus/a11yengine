<?php

namespace App\Models;

use App\Enums\ScanPageStatus;
use App\Models\Scopes\TenantScope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ScanPage extends Model
{
    use HasFactory;

    protected $fillable = [
        'agency_id',
        'scan_id',
        'url',
        'journey_step_key',
        'journey_step_position',
        'journey_step_label',
        'violations_count',
        'status',
        'axe_completed',
        'lighthouse_completed',
        'screen_reader_completed',
        'content_completed',
        'visible_text',
        'keyboard_completed',
        'interactive_completed',
    ];

    protected static function booted(): void
    {
        static::addGlobalScope(new TenantScope);
    }

    protected function casts(): array
    {
        return [
            'status' => ScanPageStatus::class,
            'journey_step_position' => 'integer',
            'violations_count' => 'integer',
            'axe_completed' => 'boolean',
            'lighthouse_completed' => 'boolean',
            'screen_reader_completed' => 'boolean',
            'content_completed' => 'boolean',
            'keyboard_completed' => 'boolean',
            'interactive_completed' => 'boolean',
        ];
    }

    public function scan(): BelongsTo
    {
        return $this->belongsTo(Scan::class);
    }

    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }

    public function findings(): HasMany
    {
        return $this->hasMany(Finding::class);
    }

    public function scopeForScanResult(Builder $query, Scan $scan, string $url, ?int $scanPageId): void
    {
        $query->where('agency_id', $scan->agency_id)
            ->where('scan_id', $scan->id)
            ->where('url', $url);

        if ($scanPageId !== null) {
            $query->whereKey($scanPageId);
        } else {
            $query->whereNull('journey_step_key');
        }
    }

    public static function findForScanResult(Scan $scan, string $url, ?int $scanPageId): ?self
    {
        $query = self::withoutGlobalScopes()->forScanResult($scan, $url, $scanPageId);

        return $scanPageId === null ? $query->first() : $query->firstOrFail();
    }
}
