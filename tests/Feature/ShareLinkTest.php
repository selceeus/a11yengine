<?php

use App\Enums\ActivityLogEvent;
use App\Enums\ConformanceReportStatus;
use App\Enums\ConformanceValue;
use App\Enums\UserRole as UserRoleEnum;
use App\Models\ActivityLog;
use App\Models\Agency;
use App\Models\Audit;
use App\Models\ConformanceReport;
use App\Models\Organization;
use App\Models\Property;
use App\Models\SharedLink;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->create();
    $this->user = User::factory()
        ->withRole(UserRoleEnum::AgencyAdmin, agencyId: $this->agency->id)
        ->create(['agency_id' => $this->agency->id]);

    $this->actingAs($this->user);
});

it('creates a hashed link for completed audits and exposes the raw URL only once', function (): void {
    $audit = Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->create([
            'prompt_context' => 'PRIVATE PROMPT DATA',
            'raw_ai_response' => 'PRIVATE MODEL RESPONSE',
        ]);

    $this->post(route('share-links.store'), [
        'report_type' => 'audit',
        'report_id' => $audit->id,
        'expires_at' => today()->addDays(30)->toDateString(),
    ])->assertRedirect(route('audits.show', $audit));

    $link = SharedLink::query()->firstOrFail();
    $shareUrl = session('shared_link_url');
    $token = basename(parse_url($shareUrl, PHP_URL_PATH));

    expect($link->token_hash)->toBe(hash('sha256', $token))
        ->and($link->token_hash)->not->toBe($token)
        ->and($link->password_hash)->toBeNull()
        ->and($link->max_views)->toBeNull()
        ->and($link->expires_at->toDateString())->toBe(today()->addDays(30)->toDateString());

    $this->get(route('audits.show', $audit))
        ->assertInertia(fn ($page) => $page
            ->where('shareUrl', $shareUrl)
            ->where('defaultExpiryDate', today()->addDays(30)->toDateString())
            ->has('shareLinks', 1));

    $this->get(route('audits.show', $audit))
        ->assertInertia(fn ($page) => $page->where('shareUrl', null));

    $this->assertDatabaseHas('activity_logs', [
        'event' => ActivityLogEvent::ReportShared->value,
        'subject_type' => 'sharedlink',
        'subject_id' => $link->id,
    ]);

    $this->app['auth']->guard()->logout();

    $this->get($shareUrl)
        ->assertOk()
        ->assertHeader('X-Robots-Tag', 'noindex, nofollow, noarchive')
        ->assertHeader('Referrer-Policy', 'no-referrer')
        ->assertInertia(fn ($page) => $page
            ->component('shared/show')
            ->where('requiresPassword', false)
            ->where('report.type', 'audit')
            ->missing('report.prompt_context')
            ->missing('report.raw_ai_response'));

    expect($link->fresh()->view_count)->toBe(1);
});

it('requires the optional password and enforces a maximum view count', function (): void {
    $audit = Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->create();
    $token = Str::random(64);
    $link = SharedLink::factory()->create([
        'agency_id' => $this->agency->id,
        'property_id' => $this->property->id,
        'shareable_type' => 'audit',
        'shareable_id' => $audit->id,
        'token_hash' => hash('sha256', $token),
        'password_hash' => Hash::make('a secure share password'),
        'max_views' => 1,
        'created_by' => $this->user->id,
    ]);

    $this->app['auth']->guard()->logout();

    $this->get(route('share.show', $token))
        ->assertInertia(fn ($page) => $page
            ->where('requiresPassword', true)
            ->where('report', null));
    expect($link->fresh()->view_count)->toBe(0);

    $this->post(route('share.password', $token), ['password' => 'incorrect password'])
        ->assertSessionHasErrors('password');
    $this->post(route('share.password', $token), ['password' => 'a secure share password'])
        ->assertRedirect(route('share.show', $token));

    $this->get(route('share.show', $token))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('requiresPassword', false));

    expect($link->fresh()->view_count)->toBe(1);
    $this->get(route('share.show', $token))->assertNotFound();
});

it('publishes only whitelisted governance and conformance report data', function (): void {
    $governance = \App\Models\GovernanceReport::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->create([
            'prompt_context' => 'PRIVATE GOVERNANCE PROMPT',
            'raw_ai_response' => 'PRIVATE GOVERNANCE RESPONSE',
        ]);
    $governanceToken = Str::random(64);
    SharedLink::factory()->create([
        'agency_id' => $this->agency->id,
        'property_id' => $this->property->id,
        'shareable_type' => 'governance',
        'shareable_id' => $governance->id,
        'token_hash' => hash('sha256', $governanceToken),
        'created_by' => $this->user->id,
    ]);

    $conformance = ConformanceReport::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->create([
            'created_by' => $this->user->id,
            'status' => ConformanceReportStatus::Published,
            'published_at' => now(),
        ]);
    $conformance->criteria()->create([
        'criterion' => '1.1.1',
        'level' => 'A',
        'title' => 'Non-text Content',
        'conformance' => ConformanceValue::NotEvaluated,
        'remarks' => 'Reviewed manually.',
        'auto_suggested' => false,
        'issue_count' => 3,
        'affected_page_count' => 2,
    ]);
    $conformanceToken = Str::random(64);
    SharedLink::factory()->create([
        'agency_id' => $this->agency->id,
        'property_id' => $this->property->id,
        'shareable_type' => 'conformance',
        'shareable_id' => $conformance->id,
        'token_hash' => hash('sha256', $conformanceToken),
        'created_by' => $this->user->id,
    ]);

    $this->app['auth']->guard()->logout();

    $this->get(route('share.show', $governanceToken))
        ->assertInertia(fn ($page) => $page
            ->where('report.type', 'governance')
            ->missing('report.prompt_context')
            ->missing('report.raw_ai_response')
            ->missing('report.recommendations.0.source_refs'));

    $this->get(route('share.show', $conformanceToken))
        ->assertInertia(fn ($page) => $page
            ->where('report.type', 'conformance')
            ->where('report.criteria.0.criterion', '1.1.1')
            ->missing('report.criteria.0.issue_count')
            ->missing('report.criteria.0.overridden_by'));
});

it('revokes a link and records the activity without exposing the token', function (): void {
    $audit = Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->create();
    $token = Str::random(64);
    $link = SharedLink::factory()->create([
        'agency_id' => $this->agency->id,
        'property_id' => $this->property->id,
        'shareable_type' => 'audit',
        'shareable_id' => $audit->id,
        'token_hash' => hash('sha256', $token),
        'created_by' => $this->user->id,
    ]);

    $this->delete(route('share-links.destroy', $link))->assertRedirect();

    expect($link->fresh()->revoked_at)->not->toBeNull();
    $this->get(route('share.show', $token))->assertNotFound();

    $activity = ActivityLog::query()
        ->where('event', ActivityLogEvent::ReportShareRevoked->value)
        ->firstOrFail();
    expect($activity->metadata)->toMatchArray([
        'report_type' => 'audit',
        'report_id' => $audit->id,
    ]);
});

it('rejects cross-agency reports and reports that are not ready to share', function (): void {
    $otherAgency = Agency::factory()->create();
    $otherOrganization = Organization::factory()->create(['agency_id' => $otherAgency->id]);
    $otherProperty = Property::factory()
        ->for($otherAgency)
        ->for($otherOrganization)
        ->create();
    $otherAudit = Audit::factory()
        ->for($otherAgency)
        ->for($otherOrganization)
        ->for($otherProperty)
        ->completed()
        ->create();

    $this->post(route('share-links.store'), [
        'report_type' => 'audit',
        'report_id' => $otherAudit->id,
    ])->assertNotFound();

    $pendingAudit = Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->create();

    $this->post(route('share-links.store'), [
        'report_type' => 'audit',
        'report_id' => $pendingAudit->id,
    ])->assertStatus(422);

    expect(SharedLink::query()->count())->toBe(0);
});
