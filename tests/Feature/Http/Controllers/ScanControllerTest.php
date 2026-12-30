<?php

use App\Enums\FindingSeverity;
use App\Enums\ScanJourneyAction;
use App\Enums\ScanStatus;
use App\Enums\UserRole as UserRoleEnum;
use App\Jobs\RunScanJob;
use App\Models\Agency;
use App\Models\Finding;
use App\Models\Organization;
use App\Models\Property;
use App\Models\Scan;
use App\Models\ScanJourney;
use App\Models\ScanJourneyStep;
use App\Models\ScanPage;
use App\Models\User;
use Illuminate\Support\Facades\Queue;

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
});

// ─── index ───────────────────────────────────────────────────────────────────

it('returns the scans index page', function (): void {
    $this->get(route('scans.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('scans/index'));
});

it('passes existing scans to the index page', function (): void {
    Scan::factory()->for($this->agency)->for($this->organization)->for($this->property)->create();

    $this->get(route('scans.index'))
        ->assertInertia(fn ($page) => $page->has('scans.data', 1));
});

it('keeps a property scan history together instead of paginating individual scans', function (): void {
    $scans = Scan::factory()->count(26)->for($this->agency)->for($this->organization)->for($this->property)
        ->create(['created_at' => now()->subDay()]);

    $this->get(route('scans.index'))
        ->assertInertia(fn ($page) => $page
            ->has('scans.data', 26)
            ->where('scans.data.0.id', $scans[25]->id)
            ->where('scans.data.25.id', $scans[0]->id)
            ->where('scans.total', 26)
            ->where('propertyPagination.current_page', 1)
            ->where('propertyPagination.last_page', 1)
            ->where('propertyPagination.total', 1)
        );
});

it('paginates properties alphabetically with stable name ties and complete scan groups', function (): void {
    $properties = collect();
    foreach (range(26, 1) as $number) {
        $property = Property::factory()->for($this->agency)->for($this->organization)->create([
            'name' => 'Website '.str_pad((string) $number, 2, '0', STR_PAD_LEFT),
        ]);
        $properties->prepend($property);
        Scan::factory()->for($this->agency)->for($this->organization)->for($property)->create();
    }
    $firstProperty = $properties->first();
    Scan::factory()->count(30)->for($this->agency)->for($this->organization)->for($firstProperty)->create();
    $tiedProperty = Property::factory()->for($this->agency)->for($this->organization)->create([
        'name' => 'website 25',
    ]);
    Scan::factory()->for($this->agency)->for($this->organization)->for($tiedProperty)->create();
    Property::factory()->for($this->agency)->for($this->organization)->create(['name' => 'No scans']);

    $this->get(route('scans.index'))
        ->assertInertia(fn ($page) => $page
            ->has('scans.data', 55)
            ->where('scans.data.0.property_id', $firstProperty->id)
            ->where('scans.total', 57)
            ->where('propertyPagination.total', 27)
            ->where('propertyPagination.last_page', 2)
            ->where('scans.data', function ($rows) use ($properties, $firstProperty): bool {
                $rows = collect($rows);

                return $rows->pluck('property_id')->unique()->sort()->values()->all()
                    === $properties->take(25)->pluck('id')->sort()->values()->all()
                    && $rows->where('property_id', $firstProperty->id)->count() === 31;
            }));

    $this->get(route('scans.index', ['page' => 2]))
        ->assertInertia(fn ($page) => $page
            ->where('propertyPagination.current_page', 2)
            ->has('scans.data', 2)
            ->where('scans.data.0.property_id', $tiedProperty->id)
            ->where('scans.data.1.property_id', $properties->last()->id)
            ->where('scans.data', fn ($rows) => collect($rows)->pluck('property_id')->sort()->values()->all()
                === collect([$tiedProperty->id, $properties->last()->id])->sort()->values()->all())
        );
});

it('passes the agency properties to the index page for the trigger form', function (): void {
    $this->get(route('scans.index'))
        ->assertInertia(fn ($page) => $page->has('properties', 1));
});

it('passes the property scan page limit and sitemap default to the trigger form', function (): void {
    $this->property->update([
        'scan_config' => [
            'max_pages' => 125,
            'discover_sitemap' => false,
        ],
    ]);

    $this->get(route('scans.index'))
        ->assertInertia(fn ($page) => $page
            ->where('properties.0.max_pages', 125)
            ->where('properties.0.discover_sitemap', false));
});

it('redirects unauthenticated users from the index', function (): void {
    $this->post('/logout');

    $this->get(route('scans.index'))->assertRedirect(route('login'));
});

it('does not expose scans from another agency on the index', function (): void {
    // ScanFactory creates its own independent agency, so this scan is invisible to $this->user
    Scan::factory()->create();

    $this->get(route('scans.index'))
        ->assertInertia(fn ($page) => $page->has('scans.data', 0));
});

it('lists every agency scan and property for a super user without splitting property groups', function (): void {
    $this->property->update(['name' => 'Zulu Website']);
    $superUser = User::factory()->withRole(UserRoleEnum::SuperUser)
        ->create(['agency_id' => $this->agency->id]);
    $scans = Scan::factory()->completed()->count(26)
        ->for($this->agency)->for($this->organization)->for($this->property)
        ->create(['created_at' => now()->subDay()]);
    $otherScan = Scan::factory()->completed()->create(['created_at' => now()]);

    $this->actingAs($superUser);
    $otherScan->property->update(['name' => 'Alpha Website']);

    $this->get(route('scans.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->has('properties', 2)
            ->has('scans.data', 27)
            ->where('scans.total', 27)
            ->where('propertyPagination.total', 2)
            ->where('propertyPagination.last_page', 1)
            ->where('scans.data.0.id', $otherScan->id)
            ->where('scans.data.0.property.id', $otherScan->property_id)
            ->where('scans.data.25.id', $scans[1]->id)
            ->where('scans.data.26.id', $scans[0]->id));

    $this->get(route('scans.show', $otherScan))->assertOk();
});

it('filters completed scans across all pages and agencies for a super user', function (string $search, bool $filterProperty): void {
    $superUser = User::factory()->withRole(UserRoleEnum::SuperUser)
        ->create(['agency_id' => $this->agency->id]);
    Scan::factory()->completed()->count(25)
        ->for($this->agency)->for($this->organization)->for($this->property)
        ->create();
    $otherProperty = Property::factory()->create([
        'name' => 'Archived Website',
        'base_url' => 'https://archive.example.test',
    ]);
    $olderScan = Scan::factory()->completed()->create([
        'agency_id' => $otherProperty->agency_id,
        'organization_id' => $otherProperty->organization_id,
        'property_id' => $otherProperty->id,
        'created_at' => now()->subMonth(),
    ]);
    Scan::factory()->failed()->create([
        'agency_id' => $otherProperty->agency_id,
        'organization_id' => $otherProperty->organization_id,
        'property_id' => $otherProperty->id,
    ]);
    $filters = ['search' => $search, 'property' => $filterProperty ? (string) $otherProperty->id : 'all', 'status' => 'completed'];

    $this->actingAs($superUser)->get(route('scans.index', $filters))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('filters', $filters)
            ->where('scans.total', 1)
            ->has('scans.data', 1)
            ->where('scans.data.0.id', $olderScan->id)
            ->has('properties', 2));
})->with([
    'property name' => ['ARCHIVED', false],
    'property URL' => ['ARCHIVE.EXAMPLE.TEST', false],
    'property selector' => ['', true],
]);

it('preserves scan filters in pagination links', function (): void {
    foreach (range(1, 26) as $number) {
        $property = Property::factory()->for($this->agency)->for($this->organization)->create();
        Scan::factory()->completed()
            ->for($this->agency)->for($this->organization)->for($property)->create();
    }
    Scan::factory()->failed()
        ->for($this->agency)->for($this->organization)->for($this->property)->create();

    $this->get(route('scans.index', ['status' => 'completed']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('scans.total', 26)
            ->has('scans.data', 25)
            ->where('propertyPagination.total', 26)
            ->where('propertyPagination.next_page_url', fn ($url) => str_contains($url, 'status=completed') && str_contains($url, 'page=2')));
});

it('rejects invalid scan filters', function (): void {
    $this->getJson(route('scans.index', ['property' => 'invalid', 'status' => 'invalid']))
        ->assertUnprocessable()
        ->assertJsonValidationErrors(['property', 'status']);
});

it('keeps scan filters restricted to authorized properties', function (): void {
    $viewer = User::factory()->withRole(UserRoleEnum::Viewer, propertyId: $this->property->id)
        ->create(['agency_id' => $this->agency->id]);
    $hiddenProperty = Property::factory()
        ->for($this->agency)->for($this->organization)->create();
    Scan::factory()->completed()
        ->for($this->agency)->for($this->organization)->for($hiddenProperty)->create();

    $this->actingAs($viewer)->get(route('scans.index', [
        'property' => $hiddenProperty->id,
        'status' => 'completed',
    ]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('scans.total', 0)
            ->has('properties', 1)
            ->where('properties.0.id', $this->property->id));
});

it('neutralizes spreadsheet formulas in CSV finding fields', function (): void {
    $scan = Scan::factory()->completed()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->create();

    Finding::factory()->create([
        'agency_id' => $this->agency->id,
        'scan_id' => $scan->id,
        'property_id' => $this->property->id,
        'element_identifier' => "\t=1+1",
        'message' => ' =HYPERLINK("https://example.com","click")',
    ]);

    $response = $this->get(route('scans.export', [$scan, 'csv']));

    $response->assertOk();
    expect($response->streamedContent())
        ->toContain("'\t=1+1")
        ->toContain("' =HYPERLINK(");
});

// ─── store ───────────────────────────────────────────────────────────────────

it('creates a scan in pending status', function (): void {
    Queue::fake();

    $this->post(route('scans.store'), ['property_id' => $this->property->id])
        ->assertRedirect();

    $scan = Scan::query()->first();

    expect($scan)->not->toBeNull()
        ->and($scan->status)->toBe(ScanStatus::Pending)
        ->and($scan->property_id)->toBe($this->property->id)
        ->and($scan->agency_id)->toBe($this->agency->id);
});

it('dispatches RunScanJob after creating a scan', function (): void {
    Queue::fake();

    $this->post(route('scans.store'), ['property_id' => $this->property->id]);

    Queue::assertPushed(RunScanJob::class, function (RunScanJob $job): bool {
        return $job->scan->id === Scan::query()->first()->id;
    });
});

it('redirects to the new scan show page after store', function (): void {
    Queue::fake();

    $this->post(route('scans.store'), ['property_id' => $this->property->id])
        ->assertRedirect(route('scans.show', Scan::query()->first()));
});

it('returns a validation error when property_id is missing', function (): void {
    Queue::fake();

    $this->post(route('scans.store'), [])
        ->assertSessionHasErrors('property_id');

    Queue::assertNothingPushed();
});

it('returns 404 when storing a scan for a property from another agency', function (): void {
    Queue::fake();

    $otherProperty = Property::factory()->create();

    $this->post(route('scans.store'), ['property_id' => $otherProperty->id])
        ->assertNotFound();

    Queue::assertNothingPushed();
});

it('redirects unauthenticated users from store', function (): void {
    $this->post('/logout');

    $this->post(route('scans.store'), ['property_id' => $this->property->id])
        ->assertRedirect(route('login'));
});

it('stores target_url when a single-page scan is requested', function (): void {
    Queue::fake();

    $this->post(route('scans.store'), [
        'property_id' => $this->property->id,
        'target_url' => 'https://example.com/about',
    ])->assertRedirect();

    $scan = Scan::query()->first();

    expect($scan->target_url)->toBe('https://example.com/about');
});

it('creates a full-site scan when target_url is omitted', function (): void {
    Queue::fake();

    $this->post(route('scans.store'), ['property_id' => $this->property->id])
        ->assertRedirect();

    expect(Scan::query()->first()->target_url)->toBeNull();
});

it('stores scan_journey_id when a journey scan is requested', function (): void {
    Queue::fake();

    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);

    $this->post(route('scans.store'), [
        'property_id' => $this->property->id,
        'scan_journey_id' => $journey->id,
    ])->assertRedirect();

    expect(Scan::query()->first()->scan_journey_id)->toBe($journey->id);
});

it('requires acknowledgement for every interactive journey scan and records the reviewed configuration', function (): void {
    config(['crawler.journey_actions_enabled' => true]);
    Queue::fake();
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'actions_acknowledged_at' => now(),
    ]);
    $step = ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'action' => ScanJourneyAction::Fill,
        'url' => null,
        'selector' => '#name',
        'value' => 'private-action-value',
        'is_sensitive' => true,
    ]);

    $data = ['property_id' => $this->property->id, 'scan_journey_id' => $journey->id];
    $this->post(route('scans.store'), $data)->assertSessionHasErrors('actions_acknowledged');
    Queue::assertNothingPushed();

    $this->post(route('scans.store'), $data + ['actions_acknowledged' => true])->assertRedirect();
    $scan = Scan::query()->sole();
    expect($scan->scan_config['journey_has_actions'])->toBeTrue()
        ->and($scan->scan_config['journey_fingerprint'])->toHaveLength(64)
        ->and(json_encode($scan->scan_config))->not->toContain('private-action-value');

    $fingerprint = $scan->scan_config['journey_fingerprint'];
    $step->update(['selector' => '#changed']);
    $this->post(route('scans.store'), $data + [
        'actions_acknowledged' => true,
        'journey_fingerprint' => $fingerprint,
    ])->assertSessionHasErrors('scan_journey_id');
    Queue::assertPushed(RunScanJob::class, 1);
});

it('rejects interactive scans before dispatch when the queue is unsafe or actions are disabled', function (): void {
    Queue::fake();
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'actions_acknowledged_at' => now(),
    ]);
    ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'action' => ScanJourneyAction::Click,
        'url' => null,
        'selector' => '#continue',
    ]);
    $data = [
        'property_id' => $this->property->id,
        'scan_journey_id' => $journey->id,
        'actions_acknowledged' => true,
    ];

    config(['crawler.journey_actions_enabled' => false]);
    $this->post(route('scans.store'), $data)->assertSessionHasErrors('scan_journey_id');
    config([
        'crawler.journey_actions_enabled' => true,
        'queue.default' => 'database',
        'queue.connections.database.retry_after' => 719,
    ]);
    $this->post(route('scans.store'), $data)->assertSessionHasErrors('scan_journey_id');
    expect(Scan::query()->count())->toBe(0);
    Queue::assertNothingPushed();
});

it('continues to queue full-site and URL-only scans when interactive actions are disabled', function (): void {
    config([
        'crawler.journey_actions_enabled' => false,
        'queue.default' => 'database',
        'queue.connections.database.retry_after' => 90,
    ]);
    Queue::fake();
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'action' => ScanJourneyAction::Visit,
    ]);

    $this->post(route('scans.store'), ['property_id' => $this->property->id])->assertRedirect();
    $this->post(route('scans.store'), [
        'property_id' => $this->property->id,
        'scan_journey_id' => $journey->id,
    ])->assertRedirect();

    expect(Scan::query()->count())->toBe(2);
    Queue::assertPushed(RunScanJob::class, 2);
});

it('refuses to queue an interactive journey that an administrator has not acknowledged', function (): void {
    Queue::fake();
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'actions_acknowledged_at' => null,
    ]);
    ScanJourneyStep::factory()->create([
        'scan_journey_id' => $journey->id,
        'action' => ScanJourneyAction::Click,
        'url' => null,
        'selector' => '#continue',
    ]);

    $this->post(route('scans.store'), [
        'property_id' => $this->property->id,
        'scan_journey_id' => $journey->id,
        'actions_acknowledged' => true,
    ])->assertSessionHasErrors('scan_journey_id');
    Queue::assertNothingPushed();
});

it('rejects an invalid target_url', function (): void {
    Queue::fake();

    $this->post(route('scans.store'), [
        'property_id' => $this->property->id,
        'target_url' => 'not-a-url',
    ])->assertSessionHasErrors('target_url');

    Queue::assertNothingPushed();
});

// ─── show ────────────────────────────────────────────────────────────────────

it('returns the scan show page', function (): void {
    $scan = Scan::factory()->for($this->agency)->for($this->organization)->for($this->property)->create();

    $this->get(route('scans.show', $scan))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('scans/show'));
});

it('passes the scan to the show page', function (): void {
    $scan = Scan::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->create();

    $this->get(route('scans.show', $scan))
        ->assertInertia(fn ($page) => $page->has('scan')
            ->where('scan.id', $scan->id)
            ->where('scan.status', ScanStatus::Pending->value)
        );
});

it('keeps auxiliary audit findings out of scan-total severity counts', function (): void {
    $scan = Scan::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->create(['total_violations' => 1]);

    foreach ([
        ['rule_key' => 'color-contrast', 'severity' => FindingSeverity::SERIOUS],
        ['rule_key' => 'sr-screen-reader-name', 'severity' => FindingSeverity::CRITICAL],
        ['rule_key' => 'content-reading-level', 'severity' => FindingSeverity::MODERATE],
        ['rule_key' => 'int-keyboard-operable', 'severity' => FindingSeverity::MINOR],
        ['rule_key' => 'kb-keyboard-focus', 'severity' => FindingSeverity::MINOR],
    ] as $finding) {
        Finding::factory()->create([
            'agency_id' => $this->agency->id,
            'property_id' => $this->property->id,
            'scan_id' => $scan->id,
            ...$finding,
        ]);
    }

    $this->get(route('scans.show', $scan))
        ->assertInertia(fn ($page) => $page
            ->where('scan.total_violations', 1)
            ->has('severityBreakdown', 1)
            ->where('severityBreakdown.0.severity', FindingSeverity::SERIOUS->value)
            ->where('severityBreakdown.0.count', 1)
            ->has('screenReaderResults', 1)
            ->where('screenReaderResults.0.rule_key', 'sr-screen-reader-name'));
});

it('includes scan pages in the show response', function (): void {
    $scan = Scan::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->create();

    ScanPage::factory()->for($scan)->for($this->agency)->count(3)->create();

    $this->get(route('scans.show', $scan))
        ->assertInertia(fn ($page) => $page->has('scan.scan_pages', 3));
});

it('includes the property on the show response', function (): void {
    $scan = Scan::factory()->for($this->agency)->for($this->organization)->for($this->property)->create();

    $this->get(route('scans.show', $scan))
        ->assertInertia(fn ($page) => $page->has('scan.property'));
});

it('returns 404 when viewing a scan from another agency', function (): void {
    $otherScan = Scan::factory()->create();

    $this->get(route('scans.show', $otherScan))->assertNotFound();
});

it('redirects unauthenticated users from show', function (): void {
    $scan = Scan::factory()->for($this->agency)->for($this->organization)->for($this->property)->create();

    $this->post('/logout');

    $this->get(route('scans.show', $scan))->assertRedirect(route('login'));
});

// ─── destroy ─────────────────────────────────────────────────────────────────

it('a propAdmin can delete a completed scan', function (): void {
    $actor = User::factory()->withRole(UserRoleEnum::PropAdmin, propertyId: $this->property->id)->create(['agency_id' => $this->agency->id]);
    $scan = Scan::factory()->for($this->agency)->for($this->organization)->for($this->property)->completed()->create();

    $this->actingAs($actor)
        ->delete(route('scans.destroy', $scan))
        ->assertRedirect(route('scans.index'));

    $this->assertDatabaseMissing('scans', ['id' => $scan->id]);
});

it('a propAdmin can delete a failed scan', function (): void {
    $actor = User::factory()->withRole(UserRoleEnum::PropAdmin, propertyId: $this->property->id)->create(['agency_id' => $this->agency->id]);
    $scan = Scan::factory()->for($this->agency)->for($this->organization)->for($this->property)->failed()->create();

    $this->actingAs($actor)
        ->delete(route('scans.destroy', $scan))
        ->assertRedirect(route('scans.index'));

    $this->assertDatabaseMissing('scans', ['id' => $scan->id]);
});

it('an editor cannot delete a scan', function (): void {
    $editor = User::factory()->withRole(UserRoleEnum::Editor, propertyId: $this->property->id)->create(['agency_id' => $this->agency->id]);
    $scan = Scan::factory()->for($this->agency)->for($this->organization)->for($this->property)->completed()->create();

    $this->actingAs($editor)
        ->delete(route('scans.destroy', $scan))
        ->assertForbidden();

    $this->assertDatabaseHas('scans', ['id' => $scan->id]);
});

it('cannot delete a pending scan', function (): void {
    $actor = User::factory()->withRole(UserRoleEnum::PropAdmin, propertyId: $this->property->id)->create(['agency_id' => $this->agency->id]);
    $scan = Scan::factory()->for($this->agency)->for($this->organization)->for($this->property)->create();

    $this->actingAs($actor)
        ->delete(route('scans.destroy', $scan))
        ->assertSessionHasErrors('scan');

    $this->assertDatabaseHas('scans', ['id' => $scan->id]);
});

it('cannot delete a running scan', function (): void {
    $actor = User::factory()->withRole(UserRoleEnum::PropAdmin, propertyId: $this->property->id)->create(['agency_id' => $this->agency->id]);
    $scan = Scan::factory()->for($this->agency)->for($this->organization)->for($this->property)->running()->create();

    $this->actingAs($actor)
        ->delete(route('scans.destroy', $scan))
        ->assertSessionHasErrors('scan');

    $this->assertDatabaseHas('scans', ['id' => $scan->id]);
});

it('returns 404 when deleting a scan from another agency', function (): void {
    $scan = Scan::factory()->completed()->create();

    $this->delete(route('scans.destroy', $scan))->assertNotFound();
});

it('passes canDelete true to the index page for a propAdmin', function (): void {
    $actor = User::factory()->withRole(UserRoleEnum::PropAdmin, propertyId: $this->property->id)->create(['agency_id' => $this->agency->id]);
    Scan::factory()->for($this->agency)->for($this->organization)->for($this->property)->completed()->create();

    $this->actingAs($actor)
        ->get(route('scans.index'))
        ->assertInertia(fn ($page) => $page->where('scans.data.0.canDelete', true));
});

it('passes canDelete false to the index page for an editor', function (): void {
    $editor = User::factory()->withRole(UserRoleEnum::Editor, propertyId: $this->property->id)->create(['agency_id' => $this->agency->id]);
    Scan::factory()->for($this->agency)->for($this->organization)->for($this->property)->completed()->create();

    $this->actingAs($editor)
        ->get(route('scans.index'))
        ->assertInertia(fn ($page) => $page->where('scans.data.0.canDelete', false));
});
