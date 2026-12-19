<?php

use App\Enums\UserRole;
use App\Models\Agency;
use App\Models\Organization;
use App\Models\Property;
use App\Models\PropertyRiskSnapshot;
use App\Models\RiskSnapshot;
use App\Models\User;
use App\Models\UserRole as UserRoleModel;

uses(Illuminate\Foundation\Testing\RefreshDatabase::class);

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->user = User::factory()
        ->withRole(UserRole::AgencyAdmin, agencyId: $this->agency->id)
        ->create(['agency_id' => $this->agency->id]);
    $this->org = Organization::factory()->create(['agency_id' => $this->agency->id]);
});

it('requires authentication', function (): void {
    $this->getJson(route('api.agencies.organizations.risk-trends', $this->agency->id))
        ->assertUnauthorized();
});

it('returns 403 when the user belongs to a different agency', function (): void {
    $other = Agency::factory()->create();

    $this->actingAs($this->user)
        ->getJson(route('api.agencies.organizations.risk-trends', $other->id))
        ->assertForbidden();
});

it('forbids property-scoped users from accessing agency-wide trends', function (): void {
    $property = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->org->id,
    ]);
    $viewer = User::factory()
        ->withRole(UserRole::Viewer, propertyId: $property->id)
        ->create(['agency_id' => $this->agency->id]);

    $this->actingAs($viewer)
        ->getJson(route('api.agencies.organizations.risk-trends', $this->agency->id))
        ->assertForbidden();
});

it('returns 422 for an invalid days parameter', function (): void {
    $this->actingAs($this->user)
        ->getJson(route('api.agencies.organizations.risk-trends', $this->agency->id).'?days=14')
        ->assertUnprocessable()
        ->assertJsonValidationErrors('days');
});

it('accepts valid days values', function (int $days): void {
    $this->actingAs($this->user)
        ->getJson(route('api.agencies.organizations.risk-trends', $this->agency->id)."?days={$days}")
        ->assertOk();
})->with([7, 30, 90]);

it('returns the correct response structure', function (): void {
    $this->actingAs($this->user)
        ->getJson(route('api.agencies.organizations.risk-trends', $this->agency->id))
        ->assertOk()
        ->assertJsonStructure(['organizations', 'days', 'generated_at']);
});

it('returns empty organizations when none exist', function (): void {
    $emptyAgency = Agency::factory()->create();
    $emptyUser = User::factory()
        ->withRole(UserRole::AgencyAdmin, agencyId: $emptyAgency->id)
        ->create(['agency_id' => $emptyAgency->id]);

    $this->actingAs($emptyUser)
        ->getJson(route('api.agencies.organizations.risk-trends', $emptyAgency->id))
        ->assertOk()
        ->assertJson(['organizations' => []]);
});

it('each organization series has the expected shape', function (): void {
    RiskSnapshot::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->org->id,
        'snapshot_date' => now()->subDays(1)->toDateString(),
    ]);

    $response = $this->actingAs($this->user)
        ->getJson(route('api.agencies.organizations.risk-trends', $this->agency->id))
        ->assertOk();

    $org = collect($response->json('organizations'))->firstWhere('id', $this->org->id);

    expect($org)->not->toBeNull()
        ->and($org)->toHaveKeys(['id', 'name', 'series'])
        ->and($org['series'][0])->toHaveKeys(['date', 'risk_score', 'open_issues']);
});

it('always returns the full date spine for the requested window', function (int $days): void {
    $response = $this->actingAs($this->user)
        ->getJson(route('api.agencies.organizations.risk-trends', $this->agency->id)."?days={$days}")
        ->assertOk();

    expect($response->json('days'))->toHaveCount($days);

    $org = collect($response->json('organizations'))->firstWhere('id', $this->org->id);
    expect($org['series'])->toHaveCount($days);
})->with([7, 30, 90]);

it('zero-fills dates that have no snapshot', function (): void {
    $response = $this->actingAs($this->user)
        ->getJson(route('api.agencies.organizations.risk-trends', $this->agency->id).'?days=7')
        ->assertOk();

    $org = collect($response->json('organizations'))->firstWhere('id', $this->org->id);

    foreach ($org['series'] as $point) {
        expect($point['risk_score'])->toBe(0)
            ->and($point['open_issues'])->toBe(0);
    }
});

it('populates snapshot values on the correct date', function (): void {
    $date = now()->subDays(2)->toDateString();

    RiskSnapshot::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->org->id,
        'snapshot_date' => $date,
        'total_risk_score' => 42,
        'open_issue_count' => 7,
    ]);

    $response = $this->actingAs($this->user)
        ->getJson(route('api.agencies.organizations.risk-trends', $this->agency->id).'?days=7')
        ->assertOk();

    $org = collect($response->json('organizations'))->firstWhere('id', $this->org->id);
    $point = collect($org['series'])->firstWhere('date', $date);

    expect($point['risk_score'])->toBe(42)
        ->and($point['open_issues'])->toBe(7);
});

it('shows all available history when the selected window has no snapshots', function (int $days): void {
    $olderDate = now()->subDays($days + 10)->toDateString();
    $newerDate = now()->subDays($days + 1)->toDateString();
    $property = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->org->id,
    ]);

    foreach ([$olderDate => 25, $newerDate => 99] as $date => $score) {
        RiskSnapshot::factory()->create([
            'agency_id' => $this->agency->id,
            'organization_id' => $this->org->id,
            'snapshot_date' => $date,
            'total_risk_score' => $score,
            'open_issue_count' => 2,
        ]);
        PropertyRiskSnapshot::query()->create([
            'property_id' => $property->id,
            'snapshot_date' => $date,
            'risk_score' => $score,
            'open_issue_count' => 2,
            'created_at' => now(),
        ]);
    }

    foreach ([
        ['api.agencies.organizations.risk-trends', $this->agency->id, 'organizations.0.series'],
        ['api.organizations.risk-trends', $this->org->id, 'series'],
        ['api.properties.risk-trends', $property->id, 'series'],
    ] as [$route, $id, $series]) {
        $response = $this->actingAs($this->user)
            ->getJson(route($route, $id)."?days={$days}")
            ->assertOk()
            ->assertJsonPath('all_time', true)
            ->assertJsonPath('days', [$olderDate, $newerDate]);

        expect(array_column($response->json($series), 'risk_score'))->toBe([25, 99]);
    }
})->with([7, 30, 90]);

it('does not invent zero scores for organizations without snapshots on historical dates', function (): void {
    $other = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $dateA = now()->subDays(40)->toDateString();
    $dateB = now()->subDays(35)->toDateString();

    foreach ([[$this->org, $dateA], [$other, $dateB]] as [$organization, $date]) {
        RiskSnapshot::factory()->create([
            'agency_id' => $this->agency->id,
            'organization_id' => $organization->id,
            'snapshot_date' => $date,
            'total_risk_score' => 10,
            'open_issue_count' => 1,
        ]);
    }

    $response = $this->actingAs($this->user)
        ->getJson(route('api.agencies.organizations.risk-trends', $this->agency->id).'?days=30')
        ->assertOk()
        ->assertJsonPath('all_time', true);

    $orgs = collect($response->json('organizations'))->keyBy('id');
    expect($orgs[$this->org->id]['series'][1]['risk_score'])->toBeNull()
        ->and($orgs[$other->id]['series'][0]['risk_score'])->toBeNull();
});

it('distinguishes no property snapshots from a snapshot with a zero score', function (): void {
    $property = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->org->id,
    ]);

    $this->actingAs($this->user)
        ->getJson(route('api.properties.risk-trends', $property->id).'?days=7')
        ->assertOk()
        ->assertJsonPath('has_data', false)
        ->assertJsonPath('all_time', false);

    PropertyRiskSnapshot::query()->create([
        'property_id' => $property->id,
        'snapshot_date' => now()->subDays(8)->toDateString(),
        'risk_score' => 0,
        'open_issue_count' => 0,
        'created_at' => now(),
    ]);

    $this->actingAs($this->user)
        ->getJson(route('api.properties.risk-trends', $property->id).'?days=7')
        ->assertOk()
        ->assertJsonPath('has_data', true)
        ->assertJsonPath('all_time', true)
        ->assertJsonPath('series.0.risk_score', 0);
});

it('excludes older snapshots when the selected window has data', function (): void {
    RiskSnapshot::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->org->id,
        'snapshot_date' => now()->subDays(8)->toDateString(),
        'total_risk_score' => 999,
        'open_issue_count' => 99,
    ]);
    RiskSnapshot::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->org->id,
        'snapshot_date' => now()->toDateString(),
        'total_risk_score' => 0,
        'open_issue_count' => 0,
    ]);

    $response = $this->actingAs($this->user)
        ->getJson(route('api.agencies.organizations.risk-trends', $this->agency->id).'?days=7')
        ->assertOk()
        ->assertJsonPath('all_time', false);

    $org = collect($response->json('organizations'))->firstWhere('id', $this->org->id);
    expect(collect($org['series'])->sum('risk_score'))->toBe(0);
});

it('does not leak data from another agency', function (): void {
    $otherAgency = Agency::factory()->create();
    $otherOrg = Organization::factory()->create(['agency_id' => $otherAgency->id]);

    RiskSnapshot::factory()->create([
        'agency_id' => $otherAgency->id,
        'organization_id' => $otherOrg->id,
        'snapshot_date' => now()->subDays(1)->toDateString(),
        'total_risk_score' => 888,
    ]);

    $response = $this->actingAs($this->user)
        ->getJson(route('api.agencies.organizations.risk-trends', $this->agency->id))
        ->assertOk();

    $orgIds = collect($response->json('organizations'))->pluck('id');
    expect($orgIds)->not->toContain($otherOrg->id);
});

it('allows super_user to access any agency', function (): void {
    $superUser = User::factory()->create(['agency_id' => $this->agency->id]);
    UserRoleModel::factory()->create([
        'user_id' => $superUser->id,
        'role' => UserRole::SuperUser,
        'agency_id' => $this->agency->id,
    ]);

    $this->actingAs($superUser)
        ->getJson(route('api.agencies.organizations.risk-trends', $this->agency->id))
        ->assertOk();
});
