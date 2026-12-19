<?php

use App\Enums\UserRole;
use App\Models\Agency;
use App\Models\Organization;
use App\Models\Property;
use App\Models\PropertyRiskSnapshot;
use App\Models\RiskSnapshot;
use App\Models\User;

uses(Illuminate\Foundation\Testing\RefreshDatabase::class);

it('adds trend-specific index and raw fields without changing the existing raw score fields', function (): void {
    $agency = Agency::factory()->create();
    $user = User::factory()
        ->withRole(UserRole::AgencyAdmin, agencyId: $agency->id)
        ->create(['agency_id' => $agency->id]);
    $organization = Organization::factory()->create(['agency_id' => $agency->id]);
    $property = Property::factory()->create([
        'agency_id' => $agency->id,
        'organization_id' => $organization->id,
    ]);
    $date = now()->toDateString();

    RiskSnapshot::factory()->create([
        'agency_id' => $agency->id,
        'organization_id' => $organization->id,
        'snapshot_date' => $date,
        'total_risk_score' => 750,
        'open_issue_count' => 3,
        'trend_risk_index' => 63,
        'trend_risk_band' => 'High',
        'trend_raw_score' => 280,
        'audited_page_count' => 5,
        'audited_property_count' => 2,
        'trend_persistence_count' => 7,
        'severity_breakdown' => ['critical' => 1, 'high' => 1, 'medium' => 1, 'low' => 0],
        'trend_new_issue_count' => 2,
        'trend_resolved_issue_count' => 1,
        'net_issue_delta_30d' => -4,
    ]);
    PropertyRiskSnapshot::query()->create([
        'property_id' => $property->id,
        'risk_score' => 125,
        'open_issue_count' => 2,
        'snapshot_date' => $date,
        'created_at' => now(),
        'trend_risk_index' => 38,
        'trend_risk_band' => 'Moderate',
        'trend_raw_score' => 90,
        'audited_page_count' => 2,
        'audited_property_count' => 1,
        'trend_persistence_count' => 4,
        'severity_breakdown' => ['critical' => 0, 'high' => 1, 'medium' => 1, 'low' => 0],
        'trend_new_issue_count' => 1,
        'trend_resolved_issue_count' => 0,
        'net_issue_delta_30d' => 1,
    ]);

    $this->actingAs($user)
        ->getJson(route('api.organizations.risk-trends', $organization->id).'?days=7')
        ->assertOk()
        ->assertJsonPath('series.6.risk_score', 750)
        ->assertJsonPath('series.6.open_issues', 3)
        ->assertJsonPath('series.6.trend.risk_index', 63)
        ->assertJsonPath('series.6.trend.risk_band', 'High')
        ->assertJsonPath('series.6.trend.snapshot_recorded', true)
        ->assertJsonPath('series.6.trend.raw_score', 280)
        ->assertJsonPath('series.6.trend.audited_property_count', 2)
        ->assertJsonPath('series.6.trend.persistence_count', 7)
        ->assertJsonPath('series.6.trend.severity_breakdown.critical', 1)
        ->assertJsonPath('series.6.trend.new_issues', 2)
        ->assertJsonPath('series.6.trend.resolved_issues', 1)
        ->assertJsonPath('series.6.trend.net_issue_delta_30d', -4);

    $this->actingAs($user)
        ->getJson(route('api.properties.risk-trends', $property->id).'?days=7')
        ->assertOk()
        ->assertJsonPath('series.6.risk_score', 125)
        ->assertJsonPath('series.6.trend.risk_index', 38)
        ->assertJsonPath('series.6.trend.raw_score', 90)
        ->assertJsonPath('series.6.trend.audited_property_count', 1)
        ->assertJsonPath('series.6.trend.persistence_count', 4);

    $this->actingAs($user)
        ->getJson(route('api.agencies.organizations.risk-trends', $agency->id).'?days=7')
        ->assertOk()
        ->assertJsonPath('organizations.0.series.6.trend.risk_index', 63)
        ->assertJsonPath('organizations.0.series.6.trend.persistence_count', 7);
});

it('marks trend data unavailable for dates without a snapshot', function (): void {
    $agency = Agency::factory()->create();
    $user = User::factory()
        ->withRole(UserRole::AgencyAdmin, agencyId: $agency->id)
        ->create(['agency_id' => $agency->id]);
    $organization = Organization::factory()->create(['agency_id' => $agency->id]);

    $this->actingAs($user)
        ->getJson(route('api.organizations.risk-trends', $organization->id).'?days=7')
        ->assertOk()
        ->assertJsonPath('series.0.risk_score', 0)
        ->assertJsonPath('series.0.trend.risk_index', null)
        ->assertJsonPath('series.0.trend.raw_score', null)
        ->assertJsonPath('series.0.trend.snapshot_recorded', false)
        ->assertJsonPath('trend_definition.scale_min', 0)
        ->assertJsonPath('trend_definition.scale_max', 100);
});

it('returns a risk-index comparison against the latest snapshot at least 30 days earlier', function (): void {
    $agency = Agency::factory()->create();
    $user = User::factory()
        ->withRole(UserRole::AgencyAdmin, agencyId: $agency->id)
        ->create(['agency_id' => $agency->id]);
    $organization = Organization::factory()->create(['agency_id' => $agency->id]);

    foreach ([
        [now()->subDays(30)->toDateString(), 40],
        [now()->toDateString(), 60],
    ] as [$date, $index]) {
        RiskSnapshot::factory()->create([
            'agency_id' => $agency->id,
            'organization_id' => $organization->id,
            'snapshot_date' => $date,
            'trend_risk_index' => $index,
        ]);
    }

    $this->actingAs($user)
        ->getJson(route('api.organizations.risk-trends', $organization->id).'?days=7')
        ->assertOk()
        ->assertJsonPath('risk_index_change_30d.current_index', 60)
        ->assertJsonPath('risk_index_change_30d.previous_index', 40)
        ->assertJsonPath('risk_index_change_30d.change_points', 20)
        ->assertJsonPath('risk_index_change_30d.change_percent', 50)
        ->assertJsonPath('risk_index_change_30d.comparison_days', 30);
});

it('selects the latest snapshot on each day and reports the comparison interval', function (): void {
    $agency = Agency::factory()->create();
    $user = User::factory()
        ->withRole(UserRole::AgencyAdmin, agencyId: $agency->id)
        ->create(['agency_id' => $agency->id]);
    $organization = Organization::factory()->create(['agency_id' => $agency->id]);
    $today = now()->startOfDay();
    $baselineDate = $today->copy()->subDays(31);

    foreach ([
        [$baselineDate, 8, 40, 100],
        [$baselineDate, 10, 45, 150],
        [$today, 8, 60, 200],
        [$today, 10, 70, 250],
    ] as [$date, $hour, $index, $riskScore]) {
        RiskSnapshot::factory()->create([
            'agency_id' => $agency->id,
            'organization_id' => $organization->id,
            'snapshot_date' => $date->toDateString(),
            'created_at' => $date->copy()->setTime($hour, 0),
            'trend_risk_index' => $index,
            'total_risk_score' => $riskScore,
        ]);
    }

    $this->actingAs($user)
        ->getJson(route('api.organizations.risk-trends', $organization->id).'?days=7')
        ->assertOk()
        ->assertJsonPath('series.6.risk_score', 250)
        ->assertJsonPath('series.6.trend.risk_index', 70)
        ->assertJsonPath('risk_index_change_30d.current_index', 70)
        ->assertJsonPath('risk_index_change_30d.previous_index', 45)
        ->assertJsonPath('risk_index_change_30d.comparison_days', 31)
        ->assertJsonPath('risk_index_change_30d.comparison_date', $baselineDate->toDateString());
});
