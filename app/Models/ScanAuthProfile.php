<?php

namespace App\Models;

use App\Enums\ScanAuthType;
use App\Models\Scopes\TenantScope;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ScanAuthProfile extends Model
{
    use HasFactory;

    protected $fillable = [
        'agency_id',
        'property_id',
        'name',
        'type',
        'config',
        'is_active',
        'read_only_acknowledged_at',
    ];

    protected static function booted(): void
    {
        static::addGlobalScope(new TenantScope);
    }

    protected function casts(): array
    {
        return [
            'type' => ScanAuthType::class,
            'config' => 'encrypted:array',
            'is_active' => 'boolean',
            'read_only_acknowledged_at' => 'datetime',
        ];
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }
}
