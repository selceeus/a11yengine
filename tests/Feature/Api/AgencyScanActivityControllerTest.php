<?php

use App\Enums\UserRole;
use App\Models\Agency;
use App\Models\Organization;
use App\Models\Property;
use App\Models\Scan;
use App\Models\User;
use App\Models\UserRole as UserRoleModel;
use Carbon\CarbonImmutable;

uses(Illuminate\Foundation\Testing\RefreshDatabase::class);

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->user = User::factory()
        ->withRole(UserRole::AgencyAdmin, agencyId: $this->agency->id)
        ->create(['agency_id' => $this->agency->id]);
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
    ]);
});

it('requires authentication', function (): void {
    $this->getJson(route('api.agencies.scans.activity', $this->agency->id))
        ->assertUnauthorized();
});

it('returns 403 when the user belongs to a different agency', function (): void {
    $otherAgency = Agency::factory()->create();

    $this->actingAs($this->user)
        ->getJson(route('api.agencies.scans.activity', $otherAgency->id))
        ->assertForbidden();
});

it('forbids property-scoped users from accessing agency-wide scan totals', function (): void {
    $viewer = User::factory()
        ->withRole(UserRole::Viewer, propertyId: $this->property->id)
        ->create(['agency_id' => $this->agency->id]);

    $this->actingAs($viewer)
        ->getJson(route('api.agencies.scans.activity', $this->agency->id))
        ->assertForbidden();
});

it('returns the correct response structure', function (): void {
    $this->actingAs($this->user)
        ->getJson(route('api.agencies.scans.activity', $this->agency->id))
        ->assertOk()
        ->assertJsonStructure(['days', 'generated_at'])
        ->assertJsonCount(30, 'days');
});

it('always returns exactly 30 day points', function (): void {
    $this->actingAs($this->user)
        ->getJson(route('api.agencies.scans.activity', $this->agency->id))
        ->assertOk()
        ->assertJsonCount(30, 'days');
});

it('each day point has the expected shape', function (): void {
    $this->actingAs($this->user)
        ->getJson(route('api.agencies.scans.activity', $this->agency->id))
        ->assertOk()
        ->assertJsonStructure(['days' => [['date', 'scans', 'violations']]]);
});

it('returns zero counts when no completed scans exist', function (): void {
    $response = $this->actingAs($this->user)
        ->getJson(route('api.agencies.scans.activity', $this->agency->id))
        ->assertOk();

    $days = collect($response->json('days'));
    expect($days->sum('scans'))->toBe(0)
        ->and($days->sum('violations'))->toBe(0);
});

it('counts completed scans and aggregates violations per day', function (): void {
    Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => now()->subDays(1),
        'total_violations' => 10,
    ]);

    Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => now()->subDays(1),
        'total_violations' => 5,
    ]);

    $response = $this->actingAs($this->user)
        ->getJson(route('api.agencies.scans.activity', $this->agency->id))
        ->assertOk();

    $days = collect($response->json('days'));
    $yesterday = now()->subDays(1)->toDateString();
    $day = $days->firstWhere('date', $yesterday);

    expect($day)->not->toBeNull()
        ->and($day['scans'])->toBe(2)
        ->and($day['violations'])->toBe(15);
});

it('groups scan activity using the requested timezone across local midnight and daylight saving time', function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-03-09 12:00:00', 'UTC'));

    foreach ([
        ['2026-03-08 05:30:00', 3],
        ['2026-03-09 04:30:00', 7],
    ] as [$completedAt, $violations]) {
        Scan::factory()->completed()->create([
            'agency_id' => $this->agency->id,
            'organization_id' => $this->organization->id,
            'property_id' => $this->property->id,
            'completed_at' => $completedAt,
            'total_violations' => $violations,
        ]);
    }

    foreach ([
        ['api.agencies.scans.activity', $this->agency->id],
        ['api.organizations.scans.activity', $this->organization->id],
        ['api.properties.scans.activity', $this->property->id],
    ] as [$route, $id]) {
        $response = $this->actingAs($this->user)
            ->getJson(route($route, $id).'?timezone=America%2FChicago')
            ->assertOk()
            ->assertJsonPath('timezone', 'America/Chicago')
            ->assertJsonPath('days.29.date', '2026-03-09');

        $days = collect($response->json('days'))->keyBy('date');
        expect($days['2026-03-07']['scans'])->toBe(1)
            ->and($days['2026-03-07']['violations'])->toBe(3)
            ->and($days['2026-03-08']['scans'])->toBe(1)
            ->and($days['2026-03-08']['violations'])->toBe(7);
    }
});

it('uses the viewer local date for the window and rejects invalid timezones', function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-15 05:30:00', 'UTC'));
    Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => '2026-12-15 02:32:00',
        'total_violations' => 5,
    ]);

    $this->actingAs($this->user)
        ->getJson(route('api.agencies.scans.activity', $this->agency->id).'?timezone=America%2FChicago')
        ->assertOk()
        ->assertJsonPath('days.29.date', '2026-12-14')
        ->assertJsonPath('days.29.scans', 1);

    $this->actingAs($this->user)
        ->getJson(route('api.agencies.scans.activity', $this->agency->id))
        ->assertOk()
        ->assertJsonPath('timezone', 'UTC')
        ->assertJsonPath('days.29.date', '2026-12-15');

    $this->actingAs($this->user)
        ->getJson(route('api.agencies.scans.activity', $this->agency->id).'?timezone=Invalid%2FZone')
        ->assertUnprocessable()
        ->assertJsonValidationErrors('timezone');
});

it('uses local calendar dates for historical scan activity', function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-12-15 12:00:00', 'UTC'));
    Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => '2026-11-01 04:30:00',
        'total_violations' => 8,
    ]);

    foreach ([
        ['api.agencies.scans.activity', $this->agency->id],
        ['api.organizations.scans.activity', $this->organization->id],
        ['api.properties.scans.activity', $this->property->id],
    ] as [$route, $id]) {
        $this->actingAs($this->user)
            ->getJson(route($route, $id).'?timezone=America%2FChicago')
            ->assertOk()
            ->assertJsonPath('all_time', true)
            ->assertJsonPath('days', [['date' => '2026-10-31', 'scans' => 1, 'violations' => 8]]);
    }
});

it('uses local midnight for the start and end of the activity window', function (): void {
    $this->travelTo(CarbonImmutable::parse('2026-03-09 12:00:00', 'UTC'));

    foreach (['2026-02-08 05:59:59', '2026-02-08 06:00:00', '2026-03-10 05:00:00'] as $completedAt) {
        Scan::factory()->completed()->create([
            'agency_id' => $this->agency->id,
            'organization_id' => $this->organization->id,
            'property_id' => $this->property->id,
            'completed_at' => $completedAt,
            'total_violations' => 1,
        ]);
    }

    $response = $this->actingAs($this->user)
        ->getJson(route('api.agencies.scans.activity', $this->agency->id).'?timezone=America%2FChicago')
        ->assertOk()
        ->assertJsonPath('all_time', false)
        ->assertJsonPath('days.0.date', '2026-02-08')
        ->assertJsonPath('days.0.scans', 1);

    expect(collect($response->json('days'))->sum('scans'))->toBe(1);
});

it('excludes non-completed scans', function (): void {
    Scan::factory()->running()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);

    Scan::factory()->failed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);

    $response = $this->actingAs($this->user)
        ->getJson(route('api.agencies.scans.activity', $this->agency->id))
        ->assertOk();

    expect(collect($response->json('days'))->sum('scans'))->toBe(0);
});

it('shows all available scan history when there are no recent completed scans', function (): void {
    $date = now()->subDays(31)->toDateString();
    Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => now()->subDays(31),
        'total_violations' => 99,
    ]);

    foreach ([
        ['api.agencies.scans.activity', $this->agency->id],
        ['api.organizations.scans.activity', $this->organization->id],
        ['api.properties.scans.activity', $this->property->id],
    ] as [$route, $id]) {
        $this->actingAs($this->user)
            ->getJson(route($route, $id))
            ->assertOk()
            ->assertJsonPath('all_time', true)
            ->assertJsonPath('days', [['date' => $date, 'scans' => 1, 'violations' => 99]]);
    }
});

it('excludes old scans when recent completed scans exist', function (): void {
    foreach ([31, 1] as $days) {
        Scan::factory()->completed()->create([
            'agency_id' => $this->agency->id,
            'organization_id' => $this->organization->id,
            'property_id' => $this->property->id,
            'completed_at' => now()->subDays($days),
            'total_violations' => $days,
        ]);
    }

    foreach ([
        ['api.agencies.scans.activity', $this->agency->id],
        ['api.organizations.scans.activity', $this->organization->id],
        ['api.properties.scans.activity', $this->property->id],
    ] as [$route, $id]) {
        $response = $this->actingAs($this->user)
            ->getJson(route($route, $id))
            ->assertOk()
            ->assertJsonPath('all_time', false)
            ->assertJsonCount(30, 'days');

        expect(collect($response->json('days'))->sum('scans'))->toBe(1)
            ->and(collect($response->json('days'))->sum('violations'))->toBe(1);
    }
});

it('forbids prop_admin from accessing agency-wide scan activity', function (): void {
    $propAdmin = User::factory()->create(['agency_id' => $this->agency->id]);
    UserRoleModel::factory()->create([
        'user_id' => $propAdmin->id,
        'role' => UserRole::PropAdmin,
        'agency_id' => $this->agency->id,
        'property_id' => $this->property->id,
    ]);

    $otherProp = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
    ]);

    Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => now()->subDays(2),
        'total_violations' => 3,
    ]);

    Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $otherProp->id,
        'completed_at' => now()->subDays(2),
        'total_violations' => 99,
    ]);

    $response = $this->actingAs($propAdmin)
        ->getJson(route('api.agencies.scans.activity', $this->agency->id))
        ->assertForbidden();
});

it('forbids prop_admin from accessing historical agency-wide scan activity', function (): void {
    $propAdmin = User::factory()->create(['agency_id' => $this->agency->id]);
    UserRoleModel::factory()->create([
        'user_id' => $propAdmin->id,
        'role' => UserRole::PropAdmin,
        'agency_id' => $this->agency->id,
        'property_id' => $this->property->id,
    ]);
    $otherProperty = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
    ]);

    foreach ([[$this->property, 3], [$otherProperty, 99]] as [$property, $violations]) {
        Scan::factory()->completed()->create([
            'agency_id' => $this->agency->id,
            'organization_id' => $this->organization->id,
            'property_id' => $property->id,
            'completed_at' => now()->subDays(31),
            'total_violations' => $violations,
        ]);
    }

    $this->actingAs($propAdmin)
        ->getJson(route('api.agencies.scans.activity', $this->agency->id))
        ->assertForbidden();
});

it('allows super_user to see all scans', function (): void {
    $superUser = User::factory()->create(['agency_id' => $this->agency->id]);
    UserRoleModel::factory()->create([
        'user_id' => $superUser->id,
        'role' => UserRole::SuperUser,
        'agency_id' => $this->agency->id,
    ]);

    Scan::factory()->completed()->count(3)->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'completed_at' => now()->subDays(1),
    ]);

    $response = $this->actingAs($superUser)
        ->getJson(route('api.agencies.scans.activity', $this->agency->id))
        ->assertOk();

    expect(collect($response->json('days'))->sum('scans'))->toBe(3);
});

it('does not leak scans from another agency', function (): void {
    $otherAgency = Agency::factory()->create();
    $otherOrg = Organization::factory()->create(['agency_id' => $otherAgency->id]);
    $otherProp = Property::factory()->create(['agency_id' => $otherAgency->id, 'organization_id' => $otherOrg->id]);

    Scan::factory()->completed()->create([
        'agency_id' => $otherAgency->id,
        'organization_id' => $otherOrg->id,
        'property_id' => $otherProp->id,
        'completed_at' => now()->subDays(1),
        'total_violations' => 50,
    ]);

    $response = $this->actingAs($this->user)
        ->getJson(route('api.agencies.scans.activity', $this->agency->id))
        ->assertOk();

    expect(collect($response->json('days'))->sum('scans'))->toBe(0);
});
