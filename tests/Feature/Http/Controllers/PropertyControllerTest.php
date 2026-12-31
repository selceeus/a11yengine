<?php

use App\Enums\ActivityLogEvent;
use App\Enums\PropertyIndustry;
use App\Enums\UserRole as UserRoleEnum;
use App\Models\ActivityLog;
use App\Models\Agency;
use App\Models\Organization;
use App\Models\Property;
use App\Models\ScheduledScan;
use App\Models\User;
use App\Rules\NotPrivateUrl;
use App\Services\IpSafetyChecker;
use Illuminate\Support\Facades\Validator;

uses(Illuminate\Foundation\Testing\RefreshDatabase::class);

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->create();

    $this->user = User::factory()->withRole(UserRoleEnum::AgencyAdmin, agencyId: $this->agency->id)->create(['agency_id' => $this->agency->id]);
    $this->actingAs($this->user);

    $this->partialMock(IpSafetyChecker::class, function ($mock): void {
        $mock->shouldReceive('isSafe')
            ->withArgs(fn (string $url): bool => in_array($url, [
                'https://test.example.com',
                'https://redirect.example.com',
                'https://retail.example.com',
                'https://noindustry.example.com',
            ], true))
            ->andReturnTrue();
    });
});

// ─── index ──────────────────────────────────────────────────────────────────

it('returns the properties index page', function (): void {
    $this->get(route('properties.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('properties/index'));
});

it('passes properties belonging to the agency', function (): void {
    $this->get(route('properties.index'))
        ->assertInertia(fn ($page) => $page->has('properties.data', 1));
});

it('paginates properties', function (): void {
    Property::factory()->count(20)->for($this->agency)->for($this->organization)->create();

    $this->get(route('properties.index'))
        ->assertInertia(fn ($page) => $page
            ->has('properties.data', 20)
            ->where('properties.current_page', 1)
            ->where('properties.last_page', 2)
            ->where('properties.total', 21)
        );

    $this->get(route('properties.index', ['page' => 2]))
        ->assertInertia(fn ($page) => $page
            ->where('properties.current_page', 2)
            ->has('properties.data', 1)
        );
});

it('does not expose properties from another agency on the index', function (): void {
    Property::factory()->create();

    $this->get(route('properties.index'))
        ->assertInertia(fn ($page) => $page->has('properties.data', 1));
});

it('combines property filters while keeping filter options tenant scoped', function (): void {
    $this->property->update([
        'name' => 'Retail property',
        'industry' => PropertyIndustry::Retail,
        'status' => 'active',
    ]);
    $other = Property::factory()->for($this->agency)->for($this->organization)->create([
        'name' => 'Technology property',
        'industry' => PropertyIndustry::Technology,
        'status' => 'inactive',
    ]);
    $foreign = Property::factory()->create(['name' => 'Foreign property']);

    foreach ([
        ['search' => 'Retail'],
        ['organization' => $this->organization->id],
        ['industry' => 'retail'],
        ['risk' => 'high'],
        ['status' => 'active'],
    ] as $filter) {
        expect(collect($this->get(route('properties.index', $filter))->inertiaProps('properties')['data'])->pluck('id'))->toContain($this->property->id);
    }

    $this->get(route('properties.index', [
        'search' => 'retail',
        'organization' => $this->organization->id,
        'industry' => 'retail',
        'risk' => 'high',
        'status' => 'active',
    ]))->assertInertia(fn ($page) => $page
        ->has('properties.data', 1)
        ->where('properties.data.0.id', $this->property->id)
        ->where('filters.risk', 'high')
        ->has('organizations', 1)
        ->has('statuses', 2)
    );

    $this->get(route('properties.index', ['organization' => $foreign->organization_id]))
        ->assertInertia(fn ($page) => $page->has('properties.data', 0));

    $this->get(route('properties.index', ['industry' => 'retail', 'risk' => 'low']))
        ->assertInertia(fn ($page) => $page->has('properties.data', 0));

    $this->get(route('properties.index', ['risk' => 'low']))
        ->assertInertia(fn ($page) => $page->has('properties.data', 1)->where('properties.data.0.id', $other->id));
});

it('filters properties without an industry or legal risk level', function (): void {
    $this->property->update(['industry' => null]);
    Property::factory()->for($this->agency)->for($this->organization)->create(['industry' => PropertyIndustry::Retail]);

    foreach (['industry' => 'none', 'risk' => 'none'] as $filter => $value) {
        $this->get(route('properties.index', [$filter => $value]))
            ->assertInertia(fn ($page) => $page->has('properties.data', 1)->where('properties.data.0.id', $this->property->id));
    }
});

it('filters legal risk using the industry risk level', function (): void {
    $this->property->update(['industry' => PropertyIndustry::Education]);
    Property::factory()->for($this->agency)->for($this->organization)->create(['industry' => PropertyIndustry::Retail]);

    $this->get(route('properties.index', ['risk' => 'medium']))
        ->assertInertia(fn ($page) => $page->has('properties.data', 1)->where('properties.data.0.id', $this->property->id));
});

it('searches properties for a zero character', function (): void {
    $this->property->update(['name' => 'Site 0', 'base_url' => 'https://zero.example']);
    Property::factory()->for($this->agency)->for($this->organization)->create([
        'name' => 'Other site',
        'base_url' => 'https://other.example',
    ]);

    $this->get(route('properties.index', ['search' => '0']))
        ->assertInertia(fn ($page) => $page->has('properties.data', 1)->where('properties.data.0.id', $this->property->id));
});

it('redirects unauthenticated users from the index', function (): void {
    $this->post('/logout');

    $this->get(route('properties.index'))->assertRedirect(route('login'));
});

// ─── create ─────────────────────────────────────────────────────────────────

it('redirects the old create page to the properties modal', function (): void {
    $this->get(route('properties.create'))
        ->assertRedirectToRoute('properties.index')
        ->assertSessionHas('open_property_create', true);

    $this->get(route('properties.index'))
        ->assertInertia(fn ($page) => $page->component('properties/index')->where('openCreateDialog', true));
});

it('passes all agency organizations to the create modal separately from filter options', function (): void {
    $emptyOrganization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    Organization::factory()->create();

    $this->get(route('properties.index'))
        ->assertInertia(fn ($page) => $page
            ->where('canCreateProperty', true)
            ->has('organizations', 1)
            ->has('availableOrganizations', 2)
            ->where('availableOrganizations', fn ($organizations) => $organizations->contains('id', $emptyOrganization->id))
        );
});

it('passes industries to the create modal', function (): void {
    $this->get(route('properties.index'))
        ->assertInertia(fn ($page) => $page->has('industries'));
});

it('prevents viewers from opening the create modal', function (): void {
    $viewer = User::factory()->create(['agency_id' => $this->agency->id]);
    $this->actingAs($viewer)
        ->withSession(['open_property_create' => true])
        ->get(route('properties.index'))
        ->assertInertia(fn ($page) => $page
            ->where('canCreateProperty', false)
            ->where('availableOrganizations', [])
            ->where('openCreateDialog', false)
        );
    $this->get(route('properties.create'))->assertForbidden();
});

it('allows organization administrators to open the create modal', function (): void {
    $orgAdmin = User::factory()
        ->withRole(UserRoleEnum::OrgAdmin, orgId: $this->organization->id)
        ->create(['agency_id' => $this->agency->id]);

    $this->actingAs($orgAdmin)
        ->get(route('properties.index'))
        ->assertInertia(fn ($page) => $page
            ->where('canCreateProperty', true)
            ->has('availableOrganizations', 1)
        );
    $this->get(route('properties.create'))->assertRedirectToRoute('properties.index');
});

// ─── store ───────────────────────────────────────────────────────────────────

it('creates a property with the correct data', function (): void {
    $this->post(route('properties.store'), [
        'organization_id' => $this->organization->id,
        'name' => 'Test Site',
        'base_url' => 'https://test.example.com',
    ])->assertRedirect();

    $property = Property::query()->where('name', 'Test Site')->first();

    expect($property)->not->toBeNull()
        ->and($property->agency_id)->toBe($this->agency->id)
        ->and($property->organization_id)->toBe($this->organization->id)
        ->and($property->base_url)->toBe('https://test.example.com');
});

it('allows only the approved loopback crawler origin when creating a local property', function (string $environment, string $url, array $addresses, bool $allowed): void {
    config(['crawler.process_env' => [
        'A11YENGINE_CRAWLER_ENVIRONMENT' => $environment,
        'A11YENGINE_CRAWLER_LOCAL_ORIGIN' => 'https://site.local',
    ]]);
    $checker = Mockery::mock(IpSafetyChecker::class)->makePartial()->shouldAllowMockingProtectedMethods();
    $checker->shouldReceive('resolveHost')->andReturn($addresses);
    $this->app->instance(IpSafetyChecker::class, $checker);

    $response = $this->post(route('properties.store'), [
        'organization_id' => $this->organization->id,
        'name' => 'Local Site',
        'base_url' => $url,
    ]);

    if ($allowed) {
        $response->assertSessionHasNoErrors();
        expect(Property::query()->where('name', 'Local Site')->value('base_url'))->toBe($url);
    } else {
        $response->assertSessionHasErrors('base_url');
    }
})->with([
    ['local', 'https://site.local', ['127.0.0.1'], true],
    ['local', 'https://SITE.local:443/path', ['127.0.0.1'], true],
    ['production', 'https://site.local', ['127.0.0.1'], false],
    ['local', 'https://other.local', ['127.0.0.1'], false],
    ['local', 'http://site.local', ['127.0.0.1'], false],
    ['local', 'https://site.local:8443', ['127.0.0.1'], false],
    ['local', 'https://site.local', ['127.0.0.1', '192.168.1.1'], false],
]);

it('continues to reject local addresses for other URL validation', function (): void {
    config(['crawler.process_env' => [
        'A11YENGINE_CRAWLER_ENVIRONMENT' => 'local',
        'A11YENGINE_CRAWLER_LOCAL_ORIGIN' => 'https://site.local',
    ]]);
    $checker = Mockery::mock(IpSafetyChecker::class)->makePartial()->shouldAllowMockingProtectedMethods();
    $checker->shouldReceive('resolveHost')->andReturn(['127.0.0.1']);
    $this->app->instance(IpSafetyChecker::class, $checker);

    expect(Validator::make(['url' => 'https://site.local'], ['url' => [new NotPrivateUrl]])->fails())->toBeTrue();
});

it('redirects to the new property after store', function (): void {
    $this->post(route('properties.store'), [
        'organization_id' => $this->organization->id,
        'name' => 'Test Site',
        'base_url' => 'https://test.example.com',
    ]);

    $property = Property::query()->where('name', 'Test Site')->first();

    $this->get(route('properties.index'));

    $this->post(route('properties.store'), [
        'organization_id' => $this->organization->id,
        'name' => 'Redirect Site',
        'base_url' => 'https://redirect.example.com',
    ])->assertRedirect(route('properties.show', Property::query()->where('name', 'Redirect Site')->first() ?? $property));
});

it('returns validation errors when required fields are missing on store', function (): void {
    $this->post(route('properties.store'), [])
        ->assertSessionHasErrors(['organization_id', 'name', 'base_url']);
});

it('returns a validation error when storing with an organization from another agency', function (): void {
    $otherOrg = Organization::factory()->create();

    $this->post(route('properties.store'), [
        'organization_id' => $otherOrg->id,
        'name' => 'Bad',
        'base_url' => 'https://bad.example.com',
    ])->assertSessionHasErrors('organization_id');
});

it('returns a validation error when base_url is not a valid URL', function (): void {
    $this->post(route('properties.store'), [
        'organization_id' => $this->organization->id,
        'name' => 'Test',
        'base_url' => 'not-a-url',
    ])->assertSessionHasErrors('base_url');
});

it('stores a property with an industry', function (): void {
    $this->post(route('properties.store'), [
        'organization_id' => $this->organization->id,
        'name' => 'Retail Site',
        'base_url' => 'https://retail.example.com',
        'industry' => PropertyIndustry::Retail->value,
    ])->assertRedirect();

    $property = Property::query()->where('name', 'Retail Site')->first();

    expect($property->industry)->toBe(PropertyIndustry::Retail)
        ->and($property->industry_label)->toBe('Retail')
        ->and($property->legal_risk_level)->toBe('high');
});

it('stores a property successfully without an industry', function (): void {
    $this->post(route('properties.store'), [
        'organization_id' => $this->organization->id,
        'name' => 'No Industry Site',
        'base_url' => 'https://noindustry.example.com',
    ])->assertRedirect();

    $property = Property::query()->where('name', 'No Industry Site')->first();

    expect($property->industry)->toBeNull();
});

it('returns a validation error when storing with an invalid industry', function (): void {
    $this->post(route('properties.store'), [
        'organization_id' => $this->organization->id,
        'name' => 'Bad Industry',
        'base_url' => 'https://badindustry.example.com',
        'industry' => 'invalid_industry',
    ])->assertSessionHasErrors('industry');
});

// ─── show ─────────────────────────────────────────────────────────────────────

it('returns the property show page', function (): void {
    $this->get(route('properties.show', $this->property))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('properties/show'));
});

it('passes the property and recent scans to the show page', function (): void {
    $this->get(route('properties.show', $this->property))
        ->assertInertia(fn ($page) => $page
            ->has('property')
            ->where('property.id', $this->property->id)
            ->has('recentScans')
        );
});

it('shows paused journey schedules on the property page and prefers an active schedule', function (): void {
    $paused = ScheduledScan::factory()->for($this->agency)->for($this->organization)->for($this->property)
        ->create([
            'is_active' => false,
            'scan_journey_id' => null,
            'journey_fingerprint' => str_repeat('a', 64),
            'pause_reason' => 'The journey was deleted.',
        ]);

    $this->get(route('properties.show', $this->property))
        ->assertInertia(fn ($page) => $page
            ->where('scheduledScan.id', $paused->id)
            ->where('scheduledScan.journey_missing', true)
            ->where('scheduledScan.pause_reason', 'The journey was deleted.')
            ->missing('scheduledScan.journey_fingerprint')
        );

    $active = ScheduledScan::factory()->for($this->agency)->for($this->organization)->for($this->property)->create();
    $this->get(route('properties.show', $this->property))
        ->assertInertia(fn ($page) => $page->where('scheduledScan.id', $active->id));
});

it('returns 404 when viewing a property from another agency', function (): void {
    $otherProperty = Property::factory()->create();

    $this->get(route('properties.show', $otherProperty))->assertNotFound();
});

it('redirects unauthenticated users from show', function (): void {
    $this->post('/logout');

    $this->get(route('properties.show', $this->property))->assertRedirect(route('login'));
});

// ─── edit ─────────────────────────────────────────────────────────────────────

it('returns the edit property page', function (): void {
    $this->get(route('properties.edit', $this->property))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('properties/edit'));
});

it('passes industries to the edit page', function (): void {
    $this->get(route('properties.edit', $this->property))
        ->assertInertia(fn ($page) => $page->has('industries'));
});

it('returns 404 when editing a property from another agency', function (): void {
    $otherProperty = Property::factory()->create();

    $this->get(route('properties.edit', $otherProperty))->assertNotFound();
});

// ─── update ───────────────────────────────────────────────────────────────────

it('updates the property', function (): void {
    $this->patch(route('properties.update', $this->property), [
        'name' => 'Updated Name',
        'base_url' => 'https://updated.example.com',
    ])->assertRedirect(route('properties.show', $this->property));

    expect($this->property->fresh())
        ->name->toBe('Updated Name')
        ->base_url->toBe('https://updated.example.com');
});

it('returns validation errors on update when fields are missing', function (): void {
    $this->patch(route('properties.update', $this->property), [])
        ->assertSessionHasErrors(['name', 'base_url']);
});

it('returns 404 when updating a property from another agency', function (): void {
    $otherProperty = Property::factory()->create();

    $this->patch(route('properties.update', $otherProperty), [
        'name' => 'Hacked',
        'base_url' => 'https://hacked.example.com',
    ])->assertNotFound();
});

it('updates the property with an industry', function (): void {
    $this->patch(route('properties.update', $this->property), [
        'name' => 'Updated Name',
        'base_url' => 'https://updated.example.com',
        'industry' => PropertyIndustry::Healthcare->value,
    ])->assertRedirect(route('properties.show', $this->property));

    expect($this->property->fresh())
        ->industry->toBe(PropertyIndustry::Healthcare)
        ->legal_risk_level->toBe('high');
});

it('returns a validation error when updating with an invalid industry', function (): void {
    $this->patch(route('properties.update', $this->property), [
        'name' => 'Updated',
        'base_url' => 'https://updated.example.com',
        'industry' => 'not_valid',
    ])->assertSessionHasErrors('industry');
});

// ─── destroy ──────────────────────────────────────────────────────────────────

it('deletes the property and redirects to index', function (): void {
    $this->delete(route('properties.destroy', $this->property))
        ->assertRedirect(route('properties.index'));

    expect(Property::withoutGlobalScopes()->find($this->property->id))->toBeNull();
    expect(ActivityLog::where('event', ActivityLogEvent::PropertyDeleted->value)->exists())->toBeTrue();
});

it('returns 404 when deleting a property from another agency', function (): void {
    $otherProperty = Property::factory()->create();

    $this->delete(route('properties.destroy', $otherProperty))->assertNotFound();
});
