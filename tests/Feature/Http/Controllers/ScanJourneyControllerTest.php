<?php

use App\Enums\ActivityLogEvent;
use App\Enums\ScanJourneyAction;
use App\Enums\UserRole as UserRoleEnum;
use App\Models\ActivityLog;
use App\Models\Agency;
use App\Models\Organization;
use App\Models\Property;
use App\Models\ScanJourney;
use App\Models\ScanJourneyStep;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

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

// ─── index ────────────────────────────────────────────────────────────────────

it('returns the journeys index page', function (): void {
    $this->get(route('journeys.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('journeys/index'));
});

it('passes existing journeys to the index page', function (): void {
    ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);

    $this->get(route('journeys.index'))
        ->assertInertia(fn ($page) => $page->has('journeys', 1));
});

it('does not expose journeys from another agency on the index', function (): void {
    ScanJourney::factory()->create();

    $this->get(route('journeys.index'))
        ->assertInertia(fn ($page) => $page->has('journeys', 0));
});

it('redirects unauthenticated users from the journeys index', function (): void {
    $this->post('/logout');

    $this->get(route('journeys.index'))->assertRedirect(route('login'));
});

// ─── create ───────────────────────────────────────────────────────────────────

it('returns the journey create page', function (): void {
    $this->get(route('journeys.create'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('journeys/create'));
});

// ─── store ────────────────────────────────────────────────────────────────────

it('creates a journey with steps', function (): void {
    $this->post(route('journeys.store'), [
        'name' => 'Marketing funnel',
        'property_id' => $this->property->id,
        'description' => 'Top-of-funnel pages',
        'steps' => [
            ['label' => 'Home', 'url' => 'https://example.com'],
            ['label' => 'About', 'url' => 'https://example.com/about'],
        ],
    ])->assertRedirect(route('journeys.index'));

    $journey = ScanJourney::query()->first();
    expect($journey)->not->toBeNull()
        ->and($journey->name)->toBe('Marketing funnel')
        ->and($journey->agency_id)->toBe($this->agency->id);

    expect(ScanJourneyStep::query()->where('scan_journey_id', $journey->id)->count())->toBe(2);
    expect(ActivityLog::where('event', ActivityLogEvent::JourneyCreated->value)->exists())->toBeTrue();
});

it('assigns positions in order when creating steps', function (): void {
    $this->post(route('journeys.store'), [
        'name' => 'Funnel',
        'property_id' => $this->property->id,
        'steps' => [
            ['label' => 'Step A', 'url' => 'https://example.com/a'],
            ['label' => 'Step B', 'url' => 'https://example.com/b'],
            ['label' => 'Step C', 'url' => 'https://example.com/c'],
        ],
    ])->assertRedirect();

    $steps = ScanJourneyStep::query()->orderBy('position')->get();
    expect($steps->pluck('position')->all())->toBe([0, 1, 2]);
});

it('returns validation errors when steps are missing', function (): void {
    $this->post(route('journeys.store'), [
        'name' => 'No steps',
        'property_id' => $this->property->id,
        'steps' => [],
    ])->assertSessionHasErrors('steps');
});

it('returns validation errors when a step url is invalid', function (): void {
    $this->post(route('journeys.store'), [
        'name' => 'Bad URL',
        'property_id' => $this->property->id,
        'steps' => [['label' => 'Home', 'url' => 'not-a-url']],
    ])->assertSessionHasErrors('steps.0.url');
});

// ─── edit ─────────────────────────────────────────────────────────────────────

it('returns the journey edit page', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    $step = ScanJourneyStep::factory()->create(['scan_journey_id' => $journey->id]);

    $this->get(route('journeys.edit', $journey))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('journeys/edit')
            ->where('journey.steps.0.id', $step->id));
});

it('returns 404 when editing a journey from another agency', function (): void {
    $otherJourney = ScanJourney::factory()->create();

    $this->get(route('journeys.edit', $otherJourney))->assertNotFound();
});

// ─── update ───────────────────────────────────────────────────────────────────

it('updates journey name and re-syncs steps', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    ScanJourneyStep::factory()->create(['scan_journey_id' => $journey->id, 'position' => 0]);

    $this->patch(route('journeys.update', $journey), [
        'name' => 'Updated name',
        'steps' => [
            ['label' => 'New Step 1', 'url' => 'https://example.com/1'],
            ['label' => 'New Step 2', 'url' => 'https://example.com/2'],
        ],
    ])->assertRedirect(route('journeys.index'));

    $journey->refresh();
    expect($journey->name)->toBe('Updated name');
    expect(ScanJourneyStep::query()->where('scan_journey_id', $journey->id)->count())->toBe(2);
    expect(ActivityLog::where('event', ActivityLogEvent::JourneyUpdated->value)->exists())->toBeTrue();
});

it('preserves step identities when reordering and editing a journey', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    $first = ScanJourneyStep::factory()->create(['scan_journey_id' => $journey->id, 'position' => 0]);
    $second = ScanJourneyStep::factory()->create(['scan_journey_id' => $journey->id, 'position' => 1]);
    $removed = ScanJourneyStep::factory()->create(['scan_journey_id' => $journey->id, 'position' => 2]);

    $this->patch(route('journeys.update', $journey), [
        'steps' => [
            ['id' => $second->id, 'label' => 'Renamed', 'url' => 'https://example.com/changed'],
            ['id' => $first->id, 'label' => $first->label, 'url' => $first->url],
            ['label' => 'New step', 'url' => 'https://example.com/new'],
        ],
    ])->assertRedirect(route('journeys.index'));

    $steps = $journey->steps()->get();
    expect($steps->pluck('position')->all())->toBe([0, 1, 2])
        ->and($steps[0]->id)->toBe($second->id)
        ->and($steps[0]->uuid)->toBe($second->uuid)
        ->and($steps[0]->label)->toBe('Renamed')
        ->and($steps[1]->id)->toBe($first->id)
        ->and($steps[1]->uuid)->toBe($first->uuid)
        ->and(Str::isUuid($steps[2]->uuid))->toBeTrue()
        ->and($steps[2]->uuid)->not->toBe($first->uuid)
        ->and(ScanJourneyStep::query()->find($removed->id))->toBeNull();
});

it('rejects steps belonging to another journey without changing either journey', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    $original = ScanJourneyStep::factory()->create(['scan_journey_id' => $journey->id]);
    $other = ScanJourneyStep::factory()->create();

    $this->patch(route('journeys.update', $journey), [
        'name' => 'Should not save',
        'steps' => [['id' => $other->id, 'label' => 'Foreign', 'url' => 'https://example.com']],
    ])->assertSessionHasErrors('steps');

    expect($journey->fresh()->name)->toBe($journey->name)
        ->and($original->fresh()->uuid)->toBe($original->uuid)
        ->and($other->fresh()->scan_journey_id)->toBe($other->scan_journey_id);
});

it('rejects duplicate step identities', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    $step = ScanJourneyStep::factory()->create(['scan_journey_id' => $journey->id]);

    $this->patch(route('journeys.update', $journey), [
        'steps' => [
            ['id' => $step->id, 'label' => 'First', 'url' => 'https://example.com/first'],
            ['id' => $step->id, 'label' => 'Second', 'url' => 'https://example.com/second'],
        ],
    ])->assertSessionHasErrors('steps');

    expect($journey->steps()->count())->toBe(1)
        ->and($step->fresh()->label)->toBe($step->label);
});

it('backfills unique step identities for existing journeys', function (): void {
    $originalConnection = DB::getDefaultConnection();
    config(['database.connections.journey_migration_test' => [
        'driver' => 'sqlite',
        'database' => ':memory:',
        'prefix' => '',
    ]]);
    DB::setDefaultConnection('journey_migration_test');

    try {
        Schema::create('scan_journey_steps', function (Blueprint $table): void {
            $table->id();
        });
        DB::table('scan_journey_steps')->insert([['id' => 1], ['id' => 2]]);

        $migration = require database_path('migrations/2026_12_04_224414_add_uuid_to_scan_journey_steps_table.php');
        $migration->up();

        $keys = DB::table('scan_journey_steps')->orderBy('id')->pluck('uuid')->all();
        expect($keys)->toHaveCount(2)
            ->and(Str::isUuid($keys[0]))->toBeTrue()
            ->and(Str::isUuid($keys[1]))->toBeTrue()
            ->and($keys[0])->not->toBe($keys[1]);
        expect(fn () => DB::table('scan_journey_steps')->where('id', 2)->update(['uuid' => $keys[0]]))
            ->toThrow(QueryException::class);

        $migration->down();
        expect(Schema::hasColumn('scan_journey_steps', 'uuid'))->toBeFalse();
    } finally {
        DB::setDefaultConnection($originalConnection);
        DB::purge('journey_migration_test');
    }
});

it('preserves existing URL steps when adding action storage', function (): void {
    $originalConnection = DB::getDefaultConnection();
    config(['database.connections.journey_action_migration_test' => [
        'driver' => 'sqlite',
        'database' => ':memory:',
        'prefix' => '',
    ]]);
    DB::setDefaultConnection('journey_action_migration_test');

    try {
        Schema::create('scan_journeys', function (Blueprint $table): void {
            $table->id();
        });
        Schema::create('scan_journey_steps', function (Blueprint $table): void {
            $table->id();
            $table->string('url', 2048);
        });
        DB::table('scan_journeys')->insert(['id' => 1]);
        DB::table('scan_journey_steps')->insert(['id' => 1, 'url' => 'https://example.com']);

        $migration = require database_path('migrations/2026_12_04_233021_add_actions_to_scan_journeys_and_steps.php');
        $migration->up();

        $step = DB::table('scan_journey_steps')->first();
        expect($step->url)->toBe('https://example.com')
            ->and($step->action)->toBe('visit')
            ->and((bool) $step->audit_after)->toBeTrue()
            ->and((bool) $step->is_sensitive)->toBeFalse()
            ->and($step->value)->toBeNull()
            ->and($step->timeout_ms)->toBe(10000)
            ->and(DB::table('scan_journeys')->value('actions_acknowledged_at'))->toBeNull();

        DB::table('scan_journey_steps')->insert(['id' => 2, 'url' => null, 'action' => 'fill']);
        expect(fn () => $migration->down())
            ->toThrow(RuntimeException::class, 'interactive or URL-less steps');

        DB::table('scan_journey_steps')->where('id', 2)->update(['url' => 'https://example.com']);
        expect(fn () => $migration->down())
            ->toThrow(RuntimeException::class, 'interactive or URL-less steps');

        DB::table('scan_journey_steps')->where('id', 2)->update(['url' => null, 'action' => 'visit']);
        expect(fn () => $migration->down())
            ->toThrow(RuntimeException::class, 'interactive or URL-less steps');

        DB::table('scan_journey_steps')->where('id', 2)->delete();
        $migration->down();
        expect(Schema::hasColumn('scan_journey_steps', 'action'))->toBeFalse()
            ->and(Schema::hasColumn('scan_journeys', 'actions_acknowledged_at'))->toBeFalse();
    } finally {
        DB::setDefaultConnection($originalConnection);
        DB::purge('journey_action_migration_test');
    }
});

it('encrypts action values and hides them from serialized journey steps', function (): void {
    $secret = 'private-test-action-value';
    $step = ScanJourneyStep::factory()->create([
        'action' => ScanJourneyAction::Fill,
        'url' => null,
        'selector' => '#password',
        'value' => $secret,
        'is_sensitive' => true,
    ]);

    $stored = DB::table('scan_journey_steps')->where('id', $step->id)->value('value');
    expect($stored)->not->toContain($secret)
        ->and($step->fresh()->value)->toBe($secret)
        ->and($step->fresh()->toArray())->not->toHaveKey('value')
        ->and($step->fresh()->action)->toBe(ScanJourneyAction::Fill);
});

// ─── destroy ──────────────────────────────────────────────────────────────────

it('deletes a journey and its steps', function (): void {
    $journey = ScanJourney::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    ScanJourneyStep::factory()->create(['scan_journey_id' => $journey->id, 'position' => 0]);

    $this->delete(route('journeys.destroy', $journey))
        ->assertRedirect(route('journeys.index'));

    expect(ScanJourney::query()->find($journey->id))->toBeNull();
    expect(ScanJourneyStep::query()->where('scan_journey_id', $journey->id)->count())->toBe(0);
    expect(ActivityLog::where('event', ActivityLogEvent::JourneyDeleted->value)->exists())->toBeTrue();
});

it('returns 403 when deleting a journey from another agency', function (): void {
    $otherJourney = ScanJourney::factory()->create();

    $this->delete(route('journeys.destroy', $otherJourney))->assertNotFound();
});
