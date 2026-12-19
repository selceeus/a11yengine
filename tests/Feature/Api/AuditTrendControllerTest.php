<?php

use App\Enums\UserRole;
use App\Models\Agency;
use App\Models\Audit;
use App\Models\Organization;
use App\Models\Property;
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
