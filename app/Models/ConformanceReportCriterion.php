<?php

namespace App\Models;

use App\Enums\ConformanceValue;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ConformanceReportCriterion extends Model
{
    /** @use HasFactory<\Database\Factories\ConformanceReportCriterionFactory> */
    use HasFactory;

    protected $fillable = [
        'conformance_report_id',
        'criterion',
        'level',
        'title',
        'conformance',
        'remarks',
        'auto_suggested',
        'issue_count',
        'affected_page_count',
        'overridden_by',
    ];

    protected function casts(): array
    {
        return [
            'conformance' => ConformanceValue::class,
            'auto_suggested' => 'boolean',
            'issue_count' => 'integer',
            'affected_page_count' => 'integer',
        ];
    }

    public function report(): BelongsTo
    {
        return $this->belongsTo(ConformanceReport::class, 'conformance_report_id');
    }

    public function overriddenBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'overridden_by');
    }
}
