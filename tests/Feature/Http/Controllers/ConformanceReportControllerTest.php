<?php

use App\Enums\ActivityLogEvent;
use App\Enums\ConformanceReportStatus;
use App\Enums\ConformanceValue;
use App\Enums\IssueSeverity;
use App\Enums\UserRole as UserRoleEnum;
use App\Models\ActivityLog;
use App\Models\Agency;
use App\Models\ConformanceReport;
use App\Models\ConformanceReportCriterion;
use App\Models\Issue;
use App\Models\Organization;
use App\Models\Property;
use App\Models\User;
use App\Services\PdfRenderer;

uses(Illuminate\Foundation\Testing\RefreshDatabase::class);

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

it('creates a WCAG 2.2 draft with conservative criterion suggestions', function (): void {
    Issue::factory()->for($this->agency)->for($this->organization)->for($this->property)->create([
        'wcag_criteria' => '1.1.1 A',
        'severity' => IssueSeverity::Low,
        'page_url' => 'https://example.test/one',
    ]);
    Issue::factory()->for($this->agency)->for($this->organization)->for($this->property)->create([
        'wcag_criteria' => '1.4.3 AA',
        'severity' => IssueSeverity::High,
        'page_url' => 'https://example.test/one',
    ]);
    Issue::factory()->for($this->agency)->for($this->organization)->for($this->property)->create([
        'wcag_criteria' => '2.4.6 AA',
        'severity' => IssueSeverity::Low,
        'page_url' => 'https://example.test/one',
    ]);
    Issue::factory()->for($this->agency)->for($this->organization)->for($this->property)->create([
        'wcag_criteria' => '2.4.6 AA',
        'severity' => IssueSeverity::Low,
        'page_url' => 'https://example.test/two',
    ]);
    Issue::factory()->for($this->agency)->for($this->organization)->for($this->property)->resolved()->create([
        'wcag_criteria' => '1.1.1 A',
    ]);

    $this->post(route('conformance-reports.store'), [
        'property_id' => $this->property->id,
        'product_name' => 'Example service',
        'product_version' => '2.1',
        'evaluation_methods' => ['Manual keyboard review'],
        'evaluation_date' => now()->toDateString(),
    ])->assertRedirect();

    $report = ConformanceReport::query()->with('criteria')->firstOrFail();
    $criteria = $report->criteria->keyBy('criterion');

    expect($report->edition)->toBe('wcag22')
        ->and($report->status)->toBe(ConformanceReportStatus::Draft)
        ->and($report->criteria)->toHaveCount(55)
        ->and($criteria->has('4.1.1'))->toBeFalse()
        ->and($criteria->has('4.1.2'))->toBeTrue()
        ->and($criteria['1.1.1']->conformance)->toBe(ConformanceValue::PartiallySupports)
        ->and($criteria['1.1.1']->issue_count)->toBe(1)
        ->and($criteria['1.4.3']->conformance)->toBe(ConformanceValue::DoesNotSupport)
        ->and($criteria['2.4.6']->conformance)->toBe(ConformanceValue::DoesNotSupport)
        ->and($criteria['3.3.8']->conformance)->toBe(ConformanceValue::NotEvaluated);
});

it('records human criterion responses and clears the automated suggestion marker', function (): void {
    $report = ConformanceReport::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->create();
    $criterion = ConformanceReportCriterion::factory()
        ->for($report, 'report')
        ->create(['criterion' => '1.1.1']);

    $this->patch(route('conformance-reports.criteria.update', [$report, $criterion]), [
        'conformance' => ConformanceValue::Supports->value,
        'remarks' => 'Manual review found no barriers for this criterion.',
    ])->assertRedirect();

    $updatedCriterion = $criterion->fresh();

    expect($updatedCriterion->conformance)->toBe(ConformanceValue::Supports)
        ->and($updatedCriterion->auto_suggested)->toBeFalse()
        ->and($updatedCriterion->overridden_by)->toBe($this->user->id)
        ->and($updatedCriterion->remarks)->toBe('Manual review found no barriers for this criterion.');
});

it('publishes a draft report and prevents subsequent edits', function (): void {
    $report = ConformanceReport::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->create();

    $this->post(route('conformance-reports.publish', $report))
        ->assertRedirect(route('conformance-reports.show', $report));

    $publishedReport = $report->fresh();

    expect($publishedReport->status)->toBe(ConformanceReportStatus::Published)
        ->and($publishedReport->published_at)->not->toBeNull();

    $this->patch(route('conformance-reports.criteria.update', [
        $report,
        $report->criteria()->create([
            'criterion' => '1.1.1',
            'level' => 'A',
            'title' => 'Non-text Content',
            'conformance' => ConformanceValue::NotEvaluated,
        ]),
    ]), [
        'conformance' => ConformanceValue::Supports->value,
        'remarks' => 'Not editable after publication.',
    ])->assertForbidden();
});

it('exports an ACR PDF through the tagged PDF renderer', function (): void {
    $report = ConformanceReport::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->create();

    $this->mock(PdfRenderer::class)
        ->shouldReceive('render')
        ->once()
        ->withArgs(fn (string $html): bool => str_contains($html, 'Accessibility Conformance Report'))
        ->andReturn('%PDF-1.7 test document');

    $response = $this->get(route('conformance-reports.export', [$report, 'pdf']))
        ->assertOk()
        ->assertHeader('content-type', 'application/pdf')
        ->assertHeader('content-disposition', 'attachment; filename="accessibility-conformance-report-'.$report->id.'.pdf"');

    expect($response->getContent())->toBe('%PDF-1.7 test document');

    $activity = ActivityLog::query()
        ->where('event', ActivityLogEvent::ReportExported->value)
        ->firstOrFail();

    expect($activity->metadata)->toBe([
        'type' => 'conformance_report',
        'format' => 'pdf',
        'report_id' => $report->id,
    ]);
});

it('exports an ACR as JSON and CSV with one entry per criterion', function (): void {
    $report = ConformanceReport::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->create();

    $report->criteria()->create([
        'criterion' => '1.1.1',
        'level' => 'A',
        'title' => 'Non-text Content',
        'conformance' => ConformanceValue::PartiallySupports,
        'remarks' => 'Some images lack alt text.',
    ]);

    $this->get(route('conformance-reports.export', [$report, 'json']))
        ->assertOk()
        ->assertHeader('content-disposition', 'attachment; filename="accessibility-conformance-report-'.$report->id.'.json"')
        ->assertJsonPath('product_name', $report->product_name)
        ->assertJsonPath('criteria.0.criterion', '1.1.1')
        ->assertJsonPath('criteria.0.conformance', ConformanceValue::PartiallySupports->value);

    $csv = $this->get(route('conformance-reports.export', [$report, 'csv']))
        ->assertOk()
        ->assertHeader('content-disposition', 'attachment; filename=accessibility-conformance-report-'.$report->id.'.csv')
        ->streamedContent();

    expect($csv)
        ->toContain('Criterion,Level,Title,Conformance,Remarks,"Issue Count","Affected Pages"')
        ->toContain('1.1.1,A,"Non-text Content"')
        ->toContain('Some images lack alt text.');
});
