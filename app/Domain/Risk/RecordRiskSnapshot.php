<?php

namespace App\Domain\Risk;

use App\Models\Organization;
use App\Models\RiskSnapshot;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Date;

class RecordRiskSnapshot
{
    public function __construct(private readonly GetOrganizationRiskSummary $summary) {}

    public function handle(Organization|int $organization): RiskSnapshot
    {
        $organizationId = $organization instanceof Organization
            ? $organization->id
            : $organization;

        $agencyId = $organization instanceof Organization
            ? $organization->agency_id
            : Organization::withoutGlobalScopes()->findOrFail($organizationId)->agency_id;

        $summary = $this->summary->handle($organizationId);
        $organizationModel = $organization instanceof Organization
            ? $organization
            : Organization::withoutGlobalScopes()->findOrFail($organizationId);
        $trend = app(CalculateRiskTrendMetrics::class)->handle(
            $organizationModel,
            CarbonImmutable::instance(Date::today()),
        );

        return RiskSnapshot::query()->create([
            'agency_id' => $agencyId,
            'organization_id' => $organizationId,
            'total_risk_score' => $summary['total_risk_score'],
            'open_issue_count' => $summary['open_issues'],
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
