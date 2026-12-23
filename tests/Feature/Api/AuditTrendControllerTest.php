<?php

use App\Enums\ScanStatus;
use App\Enums\UserRole;
use App\Models\Agency;
use App\Models\Audit;
use App\Models\Organization;
use App\Models\Property;
use App\Models\Scan;
use App\Models\User;

uses(Illuminate\Foundation\Testing\RefreshDatabase::class);

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()->for($this->agency)->for($this->organization)->create();

    $this->user = User::factory()
        ->withRole(UserRole::AgencyAdmin, agencyId: $this->agency->id)
        ->create(['agency_id' => $this->agency->id]);
});

it('requires authentication', function (): void {
    $this->getJson(route('api.properties.audits.trend', $this->property))
        ->assertUnauthorized();
});

it('returns 404 for a property belonging to another agency', function (): void {
    $otherProperty = Property::factory()->create();

    $this->actingAs($this->user)
        ->getJson(route('api.properties.audits.trend', $otherProperty))
        ->assertNotFound();
});

it('returns 422 for an invalid days parameter', function (): void {
    $this->actingAs($this->user)
        ->getJson(route('api.properties.audits.trend', $this->property).'?days=14')
        ->assertUnprocessable()
        ->assertJsonValidationErrors('days');
});

it('rejects an unsupported scan history range', function (): void {
    $this->actingAs($this->user)
        ->getJson(route('api.properties.audits.trend', $this->property).'?scan_history_range=year')
        ->assertUnprocessable()
        ->assertJsonValidationErrors('scan_history_range');
});

it('accepts valid days values', function (int $days): void {
    $this->actingAs($this->user)
        ->getJson(route('api.properties.audits.trend', $this->property)."?days={$days}")
        ->assertOk();
})->with([7, 30, 90]);

it('returns the expected response structure', function (): void {
    $this->actingAs($this->user)
        ->getJson(route('api.properties.audits.trend', $this->property))
        ->assertOk()
        ->assertJsonStructure(['history', 'audit_count', 'previous_score', 'score_delta', 'trend_direction', 'property_id', 'days', 'generated_at']);
});

it('returns empty history when no completed audits exist for the property', function (): void {
    $this->actingAs($this->user)
        ->getJson(route('api.properties.audits.trend', $this->property))
        ->assertOk()
        ->assertJson(['history' => [], 'audit_count' => 0]);
});

it('includes completed audits within the requested window', function (): void {
    Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->create(['generated_at' => now()->subDays(5)]);

    $this->actingAs($this->user)
        ->getJson(route('api.properties.audits.trend', $this->property).'?days=7')
        ->assertOk()
        ->assertJson(['audit_count' => 1, 'property_id' => $this->property->id]);
});

it('shows all historical audits when the selected window is empty', function (int $days): void {
    $audits = [];
    foreach ([$days + 20, $days + 1] as $age) {
        $audits[] = Audit::factory()
            ->for($this->agency)
            ->for($this->organization)
            ->for($this->property)
            ->completed()
            ->create(['generated_at' => now()->subDays($age), 'overall_score' => 60]);
    }

    $response = $this->actingAs($this->user)
        ->getJson(route('api.properties.audits.trend', $this->property)."?days={$days}")
        ->assertOk()
        ->assertJsonPath('audit_count', 2)
        ->assertJsonPath('all_time', true);

    expect(array_column($response->json('history'), 'id'))->toBe([$audits[0]->id, $audits[1]->id]);
})->with([7, 30, 90]);

it('keeps the selected window when a recent audit exists', function (): void {
    foreach ([10, 1] as $age) {
        Audit::factory()
            ->for($this->agency)
            ->for($this->organization)
            ->for($this->property)
            ->completed()
            ->create(['generated_at' => now()->subDays($age)]);
    }

    $this->actingAs($this->user)
        ->getJson(route('api.properties.audits.trend', $this->property).'?days=7')
        ->assertOk()
        ->assertJsonPath('all_time', false)
        ->assertJsonPath('audit_count', 1);
});

it('returns completed scan totals for properties with legacy audits and no source scan links', function (): void {
    Audit::factory()->completed()
        ->for($this->agency)->for($this->organization)->for($this->property)
        ->create([
            'summary_statistics' => ['total_issues' => 999],
            'source_scan_ids' => [],
            'overall_score' => null,
        ]);

    $scans = Scan::factory()->for($this->agency)->for($this->organization)->for($this->property);
    $completedAt = now()->subDay();
    $zero = (clone $scans)->completed()->create(['total_violations' => 0, 'completed_at' => $completedAt]);
    $nonzero = (clone $scans)->completed()->create(['total_violations' => 24, 'completed_at' => $completedAt]);

    foreach ([
        ['status' => ScanStatus::Failed],
        ['status' => ScanStatus::Running],
        ['status' => ScanStatus::Pending],
        ['completed_at' => null],
        ['completed_at' => now()->addDay()],
        ['completed_at' => now()->subDays(8)],
    ] as $attributes) {
        (clone $scans)->completed()->create($attributes);
    }

    $otherProperty = Property::factory()->for($this->agency)->for($this->organization)->create();
    Scan::factory()->completed()->for($this->agency)->for($this->organization)->for($otherProperty)->create();

    $response = $this->actingAs($this->user)
        ->getJson(route('api.properties.audits.trend', $this->property).'?days=7')
        ->assertOk()
        ->assertJsonPath('scan_history_all_time', false)
        ->assertJsonCount(2, 'scan_history')
        ->assertJsonPath('scan_history.0.finding_count', 0)
        ->assertJsonPath('scan_history.1.finding_count', 24)
        ->assertJsonPath('scan_history.0.completed_at', $completedAt->toIso8601String())
        ->assertJsonPath('audit_count', 1);

    expect(array_column($response->json('scan_history'), 'id'))->toBe([$zero->id, $nonzero->id]);
});

it('returns scan history without requiring any audit and falls back to older scans', function (int $days): void {
    $old = Scan::factory()->completed()
        ->for($this->agency)->for($this->organization)->for($this->property)
        ->create(['total_violations' => 12, 'completed_at' => now()->subDays($days + 120)]);

    $this->actingAs($this->user)
        ->getJson(route('api.properties.audits.trend', $this->property)."?days={$days}")
        ->assertOk()
        ->assertJsonPath('audit_count', 0)
        ->assertJsonPath('scan_history_all_time', true)
        ->assertJsonCount(1, 'scan_history')
        ->assertJsonPath('scan_history.0.id', $old->id)
        ->assertJsonPath('scan_history.0.finding_count', 12);

    $recent = Scan::factory()->completed()
        ->for($this->agency)->for($this->organization)->for($this->property)
        ->create(['total_violations' => 0, 'completed_at' => now()->subDays($days - 1)->startOfDay()]);

    $this->getJson(route('api.properties.audits.trend', $this->property)."?days={$days}")
        ->assertOk()
        ->assertJsonPath('scan_history_all_time', false)
        ->assertJsonCount(1, 'scan_history')
        ->assertJsonPath('scan_history.0.id', $recent->id)
        ->assertJsonPath('scan_history.0.finding_count', 0);

    $this->getJson(route('api.properties.audits.trend', $this->property)."?days={$days}&scan_history_range=all")
        ->assertOk()
        ->assertJsonPath('scan_history_all_time', true)
        ->assertJsonCount(2, 'scan_history')
        ->assertJsonPath('scan_history.0.id', $old->id)
        ->assertJsonPath('scan_history.0.finding_count', 12)
        ->assertJsonPath('scan_history.1.id', $recent->id)
        ->assertJsonPath('scan_history.1.finding_count', 0);
})->with([7, 30, 90]);

it('keeps missing scan totals distinct from zero and no scans distinct from observations', function (): void {
    $this->actingAs($this->user)
        ->getJson(route('api.properties.audits.trend', $this->property))
        ->assertOk()
        ->assertJsonPath('scan_history', [])
        ->assertJsonPath('scan_history_all_time', false);

    Scan::factory()->completed()
        ->for($this->agency)->for($this->organization)->for($this->property)
        ->create(['total_violations' => null, 'completed_at' => now()->subDay()]);

    $this->getJson(route('api.properties.audits.trend', $this->property))
        ->assertOk()
        ->assertJsonCount(1, 'scan_history')
        ->assertJsonPath('scan_history.0.finding_count', null);
});

it('allows super users to view scan history across agencies', function (): void {
    $superUser = User::factory()->withRole(UserRole::SuperUser)->create();
    $scan = Scan::factory()->completed()->create();

    $this->actingAs($superUser)
        ->getJson(route('api.properties.audits.trend', $scan->property_id))
        ->assertOk()
        ->assertJsonPath('scan_history.0.id', $scan->id);
});
