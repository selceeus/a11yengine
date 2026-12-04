<?php

use App\Enums\ActivityLogEvent;
use App\Enums\ConformanceReportStatus;
use App\Enums\ConformanceValue;
use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use App\Enums\UserRole as UserRoleEnum;
use App\Models\AccessibilityStatement;
use App\Models\Agency;
use App\Models\ConformanceReport;
use App\Models\Issue;
use App\Models\Organization;
use App\Models\Property;
use App\Models\SharedLink;
use App\Models\User;

function statementFields(array $overrides = []): array
{
    return [
        'commitment' => 'We are committed to accessibility.',
        'known_limitations' => 'Some controls need improvement.',
        'feedback_email' => 'accessibility@example.test',
        'feedback_url' => '',
        'assessment_approach' => 'Automated and manual testing.',
        'assessment_date' => today()->toDateString(),
        ...$overrides,
    ];
}

function statementAssessment(Property $property, User $user, array $overrides = []): ConformanceReport
{
    $report = ConformanceReport::factory()->for($property)->create([
        'agency_id' => $property->agency_id,
        'organization_id' => $property->organization_id,
        'created_by' => $user->id,
        'status' => ConformanceReportStatus::Published,
        'published_at' => now(),
        'evaluation_date' => today()->toDateString(),
        ...$overrides,
    ]);

    foreach (config('wcag22_criteria') as $criterion) {
        $report->criteria()->create([
            ...$criterion,
            'conformance' => ConformanceValue::Supports,
            'auto_suggested' => false,
        ]);
    }

    return $report;
}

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

it('allows property managers but rejects viewers', function (): void {
    $this->get(route('accessibility-statements.show', $this->property))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('accessibility-statements/show')
            ->where('assessment.status', 'undetermined')
            ->where('statement', null));

    $viewer = User::factory()
        ->withRole(UserRoleEnum::Viewer, propertyId: $this->property->id)
        ->create(['agency_id' => $this->agency->id]);
    $this->actingAs($viewer);
    $this->get(route('accessibility-statements.show', $this->property))->assertForbidden();
    $this->put(route('accessibility-statements.update', $this->property), statementFields())->assertForbidden();

});

it('does not expose statements or share management across agencies', function (): void {
    $otherAgency = Agency::factory()->create();
    $otherOrganization = Organization::factory()->create(['agency_id' => $otherAgency->id]);
    $otherProperty = Property::factory()->for($otherAgency)->for($otherOrganization)->create();
    $otherStatement = AccessibilityStatement::factory()->for($otherProperty)->create();

    $this->get(route('accessibility-statements.show', $otherProperty))->assertNotFound();
    $this->put(route('accessibility-statements.update', $otherProperty), statementFields())->assertNotFound();
    $this->post(route('share-links.store'), [
        'report_type' => 'statement',
        'report_id' => $otherStatement->id,
    ])->assertNotFound();
});

it('suggests only active serious and critical limitations and preserves edits after saving', function (): void {
    foreach ([
        ['Critical issue', IssueSeverity::Critical, IssueStatus::Open],
        ['Serious issue', IssueSeverity::High, IssueStatus::InProgress],
        ['Moderate issue', IssueSeverity::Medium, IssueStatus::Open],
        ['Resolved issue', IssueSeverity::Critical, IssueStatus::Resolved],
        ['Critical issue', IssueSeverity::Critical, IssueStatus::Open],
    ] as [$description, $severity, $status]) {
        Issue::factory()->for($this->agency)->for($this->organization)->for($this->property)->create([
            'description' => $description,
            'severity' => $severity,
            'status' => $status,
        ]);
    }

    $this->get(route('accessibility-statements.show', $this->property))
        ->assertInertia(fn ($page) => $page
            ->where('draft.known_limitations', "Critical issue\nSerious issue"));

    $this->put(route('accessibility-statements.update', $this->property), statementFields([
        'known_limitations' => 'A reviewed limitation.',
    ]))->assertRedirect(route('accessibility-statements.show', $this->property));

    Issue::factory()->for($this->agency)->for($this->organization)->for($this->property)->create([
        'description' => 'A newer critical issue',
        'severity' => IssueSeverity::Critical,
        'status' => IssueStatus::Open,
    ]);

    $this->get(route('accessibility-statements.show', $this->property))
        ->assertInertia(fn ($page) => $page
            ->where('statement.known_limitations', 'A reviewed limitation.')
            ->where('draft', null));
});

it('requires valid public feedback details and a non-future assessment date', function (): void {
    $url = route('accessibility-statements.update', $this->property);

    $this->from(route('accessibility-statements.show', $this->property))
        ->put($url, statementFields(['feedback_email' => '', 'feedback_url' => '']))
        ->assertSessionHasErrors(['feedback_email', 'feedback_url']);
    $this->put($url, statementFields(['feedback_email' => 'not-an-email']))
        ->assertSessionHasErrors('feedback_email');
    $this->put($url, statementFields(['feedback_email' => '', 'feedback_url' => 'javascript:alert(1)']))
        ->assertSessionHasErrors('feedback_url');
    $this->put($url, statementFields(['assessment_date' => today()->addDay()->toDateString()]))
        ->assertSessionHasErrors('assessment_date');
    $this->put($url, statementFields(['known_limitations' => str_repeat('x', 20001)]))
        ->assertSessionHasErrors('known_limitations');

    $this->put($url, statementFields([
        'feedback_email' => '',
        'feedback_url' => 'https://example.test/feedback',
    ]))->assertSessionHasNoErrors();
});

it('does not silently truncate oversized suggested limitations', function (): void {
    $description = str_repeat('x', 20001);
    Issue::factory()->for($this->agency)->for($this->organization)->for($this->property)->create([
        'description' => $description,
        'severity' => IssueSeverity::Critical,
        'status' => IssueStatus::Open,
    ]);

    $this->get(route('accessibility-statements.show', $this->property))
        ->assertInertia(fn ($page) => $page->where('draft.known_limitations', $description));
});

it('creates and updates one statement per property and records both events', function (): void {
    $url = route('accessibility-statements.update', $this->property);
    $this->put($url, statementFields())->assertRedirect();
    $this->put($url, statementFields(['commitment' => 'Updated commitment.']))->assertRedirect();

    expect(AccessibilityStatement::query()->where('property_id', $this->property->id)->count())->toBe(1);
    $this->assertDatabaseHas('accessibility_statements', [
        'agency_id' => $this->agency->id,
        'property_id' => $this->property->id,
        'commitment' => 'Updated commitment.',
    ]);
    $this->assertDatabaseHas('activity_logs', ['event' => ActivityLogEvent::AccessibilityStatementCreated->value]);
    $this->assertDatabaseHas('activity_logs', ['event' => ActivityLogEvent::AccessibilityStatementUpdated->value]);
});

it('requires a complete manually reviewed assessment before declaring conformance', function (): void {
    $report = statementAssessment($this->property, $this->user);
    $url = route('accessibility-statements.show', $this->property);
    $criterion = $report->criteria()->firstOrFail();

    $criterion->update(['auto_suggested' => true]);
    $this->get($url)->assertInertia(fn ($page) => $page->where('assessment.status', 'undetermined'));

    $criterion->update(['auto_suggested' => false, 'conformance' => ConformanceValue::NotEvaluated]);
    $this->get($url)->assertInertia(fn ($page) => $page->where('assessment.status', 'undetermined'));

    $criterion->update(['conformance' => ConformanceValue::NotApplicable]);
    $this->get($url)->assertInertia(fn ($page) => $page->where('assessment.status', 'fully_conformant'));

    $criterion->update(['conformance' => ConformanceValue::PartiallySupports]);
    $this->get($url)->assertInertia(fn ($page) => $page->where('assessment.status', 'not_fully_conformant'));

    $criterion->update(['conformance' => ConformanceValue::DoesNotSupport]);
    $this->get($url)->assertInertia(fn ($page) => $page->where('assessment.status', 'not_fully_conformant'));

    $report->criteria()->update(['conformance' => ConformanceValue::NotApplicable->value]);
    $this->get($url)->assertInertia(fn ($page) => $page->where('assessment.status', 'undetermined'));

    $criterion->delete();
    $this->get($url)->assertInertia(fn ($page) => $page->where('assessment.status', 'undetermined'));
});

it('escapes user content in the copyable HTML snippet', function (): void {
    $statement = AccessibilityStatement::factory()->for($this->property)->create([
        'commitment' => '<script>alert("commitment")</script>',
        'known_limitations' => '<img src=x onerror=alert(1)>',
        'assessment_approach' => 'Manual <review>',
        'feedback_url' => 'https://example.test/feedback?a=1&b=2',
    ]);

    expect($statement->agency_id)->toBe($this->agency->id);

    $this->get(route('accessibility-statements.show', $this->property))
        ->assertInertia(fn ($page) => $page
            ->where('htmlSnippet', fn (string $html): bool => str_contains($html, '&lt;script&gt;')
                && str_contains($html, '&lt;img')
                && str_contains($html, 'Manual &lt;review&gt;')
                && str_contains($html, 'a=1&amp;b=2')
                && ! str_contains($html, '<script>')));
});

it('shares only public statement data, reflects the latest ACR, and supports revocation', function (): void {
    $report = statementAssessment($this->property, $this->user, ['published_at' => now()->subDay()]);
    $statement = AccessibilityStatement::factory()->for($this->property)->create();

    $this->post(route('share-links.store'), [
        'report_type' => 'statement',
        'report_id' => $statement->id,
    ])->assertRedirect(route('accessibility-statements.show', $this->property));

    $shareUrl = session('shared_link_url');
    $link = SharedLink::query()->firstOrFail();
    $otherAgency = Agency::factory()->create();
    $otherUser = User::factory()
        ->withRole(UserRoleEnum::AgencyAdmin, agencyId: $otherAgency->id)
        ->create(['agency_id' => $otherAgency->id]);
    $this->actingAs($otherUser);

    $this->get($shareUrl)
        ->assertOk()
        ->assertHeader('X-Robots-Tag', 'noindex, nofollow, noarchive')
        ->assertInertia(fn ($page) => $page
            ->component('shared/show')
            ->where('report.type', 'statement')
            ->where('report.conformance_status', 'fully_conformant')
            ->where('report.feedback_email', $statement->feedback_email)
            ->missing('report.agency_id')
            ->missing('report.created_by')
            ->missing('report.evaluation_methods'));

    statementAssessment($this->property, $this->user, [
        'status' => ConformanceReportStatus::Draft,
        'published_at' => null,
    ]);
    $this->get($shareUrl)
        ->assertInertia(fn ($page) => $page->where('report.conformance_status', 'fully_conformant'));

    $newer = statementAssessment($this->property, $this->user);
    $newer->criteria()->firstOrFail()->delete();
    $this->get($shareUrl)
        ->assertInertia(fn ($page) => $page->where('report.conformance_status', 'undetermined'));

    $this->actingAs($this->user);
    $this->delete(route('share-links.destroy', $link))->assertRedirect();
    $this->get($shareUrl)->assertNotFound();

    $this->post(route('share-links.store'), [
        'report_type' => 'statement',
        'report_id' => $statement->id,
    ])->assertRedirect();
    $staleUrl = session('shared_link_url');
    $statement->delete();
    $this->get($staleUrl)->assertNotFound();

    expect($report->fresh()->status)->toBe(ConformanceReportStatus::Published);
});
