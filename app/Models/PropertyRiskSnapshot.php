<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PropertyRiskSnapshot extends Model
{
    public $timestamps = false;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'property_id',
        'risk_score',
        'open_issue_count',
        'trend_risk_index',
        'trend_risk_band',
        'trend_index_unavailable_reason',
        'trend_raw_score',
        'audited_page_count',
        'audited_property_count',
        'trend_persistence_count',
        'severity_breakdown',
        'trend_new_issue_count',
        'trend_resolved_issue_count',
        'net_issue_delta_30d',
        'snapshot_date',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'risk_score' => 'integer',
            'open_issue_count' => 'integer',
            'trend_risk_index' => 'integer',
            'trend_raw_score' => 'integer',
            'audited_page_count' => 'integer',
            'audited_property_count' => 'integer',
            'trend_persistence_count' => 'integer',
            'severity_breakdown' => 'array',
            'trend_new_issue_count' => 'integer',
            'trend_resolved_issue_count' => 'integer',
            'net_issue_delta_30d' => 'integer',
            'snapshot_date' => 'date',
            'created_at' => 'datetime',
        ];
    }

    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }
}
