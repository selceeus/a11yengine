<?php

namespace App\Domain\Risk;

use App\Models\Property;
use App\Models\PropertyRiskSnapshot;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Date;

class RecordPropertyRiskSnapshot
{
    public function __construct(private readonly CalculatePropertyRiskScore $calculator) {}

    public function handle(Property|int $property): PropertyRiskSnapshot
    {
        $propertyId = $property instanceof Property ? $property->id : $property;

        $scores = $this->calculator->handle($propertyId);
        $propertyModel = $property instanceof Property
            ? $property
            : Property::withoutGlobalScopes()->findOrFail($propertyId);
        $trend = app(CalculateRiskTrendMetrics::class)->handle(
            $propertyModel,
            CarbonImmutable::instance(Date::today()),
        );

        return PropertyRiskSnapshot::query()->create([
            'property_id' => $propertyId,
            'risk_score' => $scores['risk_score'],
            'open_issue_count' => $scores['open_issue_count'],
            'trend_risk_index' => $trend['risk_index'],
            'trend_risk_band' => $trend['risk_band'],
            'trend_index_unavailable_reason' => $trend['risk_index_unavailable_reason'],
            'trend_raw_score' => $trend['raw_weighted_score'],
            'audited_page_count' => $trend['audited_page_count'],
            'audited_property_count' => $trend['audited_property_count'],
            'trend_persistence_count' => $trend['persistence_count'],
            'severity_breakdown' => $trend['severity_breakdown'],
            'trend_new_issue_count' => $trend['new_issue_count'],
            'trend_resolved_issue_count' => $trend['resolved_issue_count'],
            'net_issue_delta_30d' => $trend['net_issue_delta_30d'],
            'snapshot_date' => Date::today(),
            'created_at' => Date::now(),
        ]);
    }
}
