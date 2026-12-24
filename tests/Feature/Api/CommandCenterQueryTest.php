<?php

use App\Enums\IssueStatus;
use App\Enums\UserRole;
use App\Models\Agency;
use App\Models\Issue;
use App\Models\Organization;
use App\Models\Property;
use App\Models\Scan;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'name' => 'Allowed property',
    ]);
    $this->user = User::factory()
        ->withRole(UserRole::Viewer, propertyId: $this->property->id)
        ->create(['agency_id' => $this->agency->id]);
});

it('requires authentication and an allowed query', function (): void {
    $this->getJson(route('command-center.query', ['kind' => 'properties']))->assertUnauthorized();

    $this->actingAs($this->user)
        ->getJson(route('command-center.query', ['kind' => 'arbitrary_sql']))
        ->assertUnprocessable()
        ->assertJsonValidationErrors('kind');
});

it('restricts every dataset to accessible properties and the active tenant', function (): void {
    $otherProperty = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'name' => 'Private property',
    ]);
    $otherAgency = Agency::factory()->create();
    $otherOrganization = Organization::factory()->create(['agency_id' => $otherAgency->id]);
    $otherTenantProperty = Property::factory()->create([
        'agency_id' => $otherAgency->id,
        'organization_id' => $otherOrganization->id,
    ]);

    $issueIds = [];
    $scanIds = [];
    foreach ([$this->property, $otherProperty, $otherTenantProperty] as $property) {
        $issueIds[$property->id] = Issue::factory()->create([
            'agency_id' => $property->agency_id,
            'organization_id' => $property->organization_id,
            'property_id' => $property->id,
            'rule_key' => 'test-'.$property->id,
        ])->id;
        $scanIds[$property->id] = Scan::factory()->failed()->create([
            'agency_id' => $property->agency_id,
            'organization_id' => $property->organization_id,
            'property_id' => $property->id,
        ])->id;
    }

    $this->actingAs($this->user);

    foreach ([
        'properties' => $this->property->id,
        'active_issues' => $issueIds[$this->property->id],
        'failed_scans' => $scanIds[$this->property->id],
    ] as $kind => $expectedId) {
        $this->getJson(route('command-center.query', ['kind' => $kind]))
            ->assertOk()
            ->assertJsonCount(1, 'results')
            ->assertJsonPath('results.0.id', $expectedId)
            ->assertJsonPath('has_more', false);

        $this->getJson(route('command-center.query', ['kind' => $kind, 'property_id' => $otherProperty->id]))
            ->assertOk()
            ->assertJsonCount(0, 'results');
    }
});

it('returns no records for a user without property access', function (): void {
    $user = User::factory()->create(['agency_id' => $this->agency->id]);
    $this->actingAs($user);

    foreach (['properties', 'active_issues', 'failed_scans'] as $kind) {
        $this->getJson(route('command-center.query', ['kind' => $kind]))
            ->assertOk()
            ->assertJsonCount(0, 'results');
    }
});

it('excludes records when their property has moved to another agency', function (): void {
    $attributes = [
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ];
    Issue::factory()->create($attributes);
    Scan::factory()->failed()->create($attributes);
    $admin = User::factory()->withRole(UserRole::AgencyAdmin, agencyId: $this->agency->id)
        ->create(['agency_id' => $this->agency->id]);
    $otherAgency = Agency::factory()->create();
    $otherOrganization = Organization::factory()->create(['agency_id' => $otherAgency->id]);
    $this->property->update(['agency_id' => $otherAgency->id, 'organization_id' => $otherOrganization->id]);

    $this->actingAs($admin);
    foreach (['active_issues', 'failed_scans'] as $kind) {
        $this->getJson(route('command-center.query', ['kind' => $kind]))
            ->assertOk()->assertJsonCount(0, 'results');
    }
});

it('returns only active issues and failed scans', function (): void {
    $attributes = [
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ];
    $active = Issue::factory()->create([...$attributes, 'status' => IssueStatus::InProgress]);
    Issue::factory()->resolved()->create($attributes);
    $failed = Scan::factory()->failed()->create($attributes);
    Scan::factory()->completed()->create($attributes);

    $this->actingAs($this->user)
        ->getJson(route('command-center.query', ['kind' => 'active_issues']))
        ->assertOk()
        ->assertJsonCount(1, 'results')
        ->assertJsonPath('results.0.id', $active->id)
        ->assertJsonPath('results.0.status', 'in_progress');

    $this->getJson(route('command-center.query', ['kind' => 'failed_scans']))
        ->assertOk()
        ->assertJsonCount(1, 'results')
        ->assertJsonPath('results.0.id', $failed->id)
        ->assertJsonPath('results.0.status', 'failed');
});

it('limits results and reports truncation', function (): void {
    Issue::factory()->count(21)->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);

    $this->actingAs($this->user)
        ->getJson(route('command-center.query', ['kind' => 'active_issues']))
        ->assertOk()
        ->assertJsonPath('limit', 20)
        ->assertJsonPath('has_more', true)
        ->assertJsonCount(20, 'results');
});
