<?php

namespace App\Models;

use App\Enums\ConformanceReportStatus;
use App\Models\Scopes\TenantScope;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ConformanceReport extends Model
{
    /** @use HasFactory<\Database\Factories\ConformanceReportFactory> */
    use HasFactory;

    protected $fillable = [
        'agency_id',
        'organization_id',
        'property_id',
        'source_scan_id',
        'created_by',
        'published_by',
        'edition',
        'product_name',
        'product_version',
        'evaluation_methods',
        'evaluation_date',
        'status',
        'published_at',
    ];

    protected static function booted(): void
    {
        static::addGlobalScope(new TenantScope);
    }

    protected function casts(): array
    {
        return [
            'evaluation_methods' => 'array',
            'evaluation_date' => 'date',
            'status' => ConformanceReportStatus::class,
            'published_at' => 'datetime',
        ];
    }

    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function sourceScan(): BelongsTo
    {
        return $this->belongsTo(Scan::class, 'source_scan_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function publisher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'published_by');
    }

    public function criteria(): HasMany
    {
        return $this->hasMany(ConformanceReportCriterion::class)->orderBy('id');
    }
}
