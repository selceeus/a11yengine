<?php

use App\Enums\AuditStatus;
use App\Enums\FindingSeverity;
use App\Enums\PdfScanStatus;
use App\Enums\UserRole as UserRoleEnum;
use App\Jobs\GenerateAiAuditJob;
use App\Models\Agency;
use App\Models\Audit;
use App\Models\Finding;
use App\Models\Organization;
use App\Models\PdfDocument;
use App\Models\Property;
use App\Models\Scan;
use App\Models\User;
use App\Services\PdfRenderer;
use Illuminate\Support\Facades\Queue;

uses(Illuminate\Foundation\Testing\RefreshDatabase::class);

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()->for($this->agency)->for($this->organization)->create();

    $this->user = User::factory()->withRole(UserRoleEnum::AgencyAdmin, agencyId: $this->agency->id)->create(['agency_id' => $this->agency->id]);
    $this->actingAs($this->user);

    Queue::fake();
});

// --- index -------------------------------------------------------------------

it('returns the audits index page', function (): void {
    $this->get(route('audits.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('audits/index'));
});

it('passes paginated audits belonging to the agency', function (): void {
    Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->count(3)
        ->create();

    $this->get(route('audits.index'))
        ->assertInertia(fn ($page) => $page->has('audits.data', 3));
});

it('does not expose audits from another agency on the index', function (): void {
    Audit::factory()->count(2)->create();

    Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->create();

    $this->get(route('audits.index'))
        ->assertInertia(fn ($page) => $page->has('audits.data', 1));
});

it('filters audits before pagination and preserves combined filters in page links', function (): void {
    $otherProperty = Property::factory()->for($this->agency)->for($this->organization)->create();
    Audit::factory()->for($this->agency)->for($this->organization)->for($this->property)
        ->count(21)->create(['title' => 'Quarterly review', 'status' => AuditStatus::Completed]);
    Audit::factory()->for($this->agency)->for($this->organization)->for($this->property)
        ->create(['title' => 'Quarterly review', 'status' => AuditStatus::Pending]);
    Audit::factory()->for($this->agency)->for($this->organization)->for($this->property)
        ->create(['title' => 'Annual review', 'status' => AuditStatus::Completed]);
    Audit::factory()->for($this->agency)->for($this->organization)->for($otherProperty)
        ->create(['title' => 'Quarterly review', 'status' => AuditStatus::Completed]);
    Audit::factory()->create(['title' => 'Quarterly review', 'status' => AuditStatus::Completed]);

    $filters = ['property_id' => (string) $this->property->id, 'search' => 'quarterly', 'status' => 'completed'];

    $this->get(route('audits.index', $filters))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('filters', $filters)
            ->where('audits.total', 21)
            ->has('audits.data', 20)
            ->where('audits.last_page', 2)
            ->where('audits.next_page_url', fn (string $url) => str_contains($url, 'property_id='.$this->property->id)
                && str_contains($url, 'search=quarterly')
                && str_contains($url, 'status=completed'))
        );

    $this->get(route('audits.index', [...$filters, 'page' => 2]))
        ->assertInertia(fn ($page) => $page
            ->has('audits.data', 1)
            ->where('audits.data.0.property.id', $this->property->id)
            ->where('audits.data.0.status', 'completed')
            ->where('audits.prev_page_url', fn (string $url) => str_contains($url, 'search=quarterly')
                && str_contains($url, 'status=completed')
                && str_contains($url, 'property_id='.$this->property->id))
        );
});

it('filters each audit column and keeps properties tenant scoped', function (): void {
    $otherProperty = Property::factory()->for($this->agency)->for($this->organization)->create();
    $foreignProperty = Property::factory()->create();
    Audit::factory()->for($this->agency)->for($this->organization)->for($this->property)
        ->create(['title' => 'Report 0', 'status' => AuditStatus::Processing]);
    Audit::factory()->for($this->agency)->for($this->organization)->for($otherProperty)
        ->create(['title' => 'Another report', 'status' => AuditStatus::Failed]);
    Audit::factory()->create([
        'agency_id' => $foreignProperty->agency_id,
        'organization_id' => $foreignProperty->organization_id,
        'property_id' => $foreignProperty->id,
        'title' => 'Report 0',
        'status' => AuditStatus::Processing,
    ]);

    foreach ([
        ['property_id' => $this->property->id],
        ['search' => '0'],
        ['status' => 'processing'],
    ] as $filter) {
        $this->get(route('audits.index', $filter))
            ->assertInertia(fn ($page) => $page
                ->where('audits.total', 1)
                ->where('audits.data.0.title', 'Report 0')
                ->has('properties', 2));
    }

    $this->get(route('audits.index', ['property_id' => $foreignProperty->id]))
        ->assertInertia(fn ($page) => $page->where('audits.total', 0)->has('properties', 2));

    $this->get(route('audits.index', ['search' => 'no matching title']))
        ->assertInertia(fn ($page) => $page
            ->where('filters.search', 'no matching title')
            ->where('audits.total', 0)
            ->has('audits.data', 0));

    $this->get(route('audits.index'))
        ->assertInertia(fn ($page) => $page
            ->where('filters', ['property_id' => '', 'search' => '', 'status' => ''])
            ->where('audits.total', 2));
});

it('redirects unauthenticated users from the index', function (): void {
    $this->post('/logout');

    $this->get(route('audits.index'))->assertRedirect(route('login'));
});

// --- store -------------------------------------------------------------------

it('creates an audit and dispatches GenerateAiAuditJob', function (): void {
    $this->post(route('audits.store'), [
        'property_id' => $this->property->id,
        'title' => 'My Test Audit',
    ])->assertRedirect();

    $this->assertDatabaseHas('audits', [
        'agency_id' => $this->agency->id,
        'property_id' => $this->property->id,
        'title' => 'My Test Audit',
        'status' => AuditStatus::Pending->value,
    ]);

    Queue::assertPushed(GenerateAiAuditJob::class);
});

it('auto-generates a title when none is provided', function (): void {
    $this->post(route('audits.store'), [
        'property_id' => $this->property->id,
    ])->assertRedirect();

    $audit = Audit::withoutGlobalScopes()->where('property_id', $this->property->id)->first();
    expect($audit->title)->toBe('Audit — '.$this->property->name.' — '.now()->format('M j, Y'));
});

it('returns a validation error when property_id is missing', function (): void {
    $this->post(route('audits.store'), [])->assertSessionHasErrors('property_id');

    Queue::assertNothingPushed();
});

it('returns 404 when store targets a property from another agency', function (): void {
    $otherProperty = Property::factory()->create();

    $this->post(route('audits.store'), [
        'property_id' => $otherProperty->id,
    ])->assertNotFound();

    Queue::assertNothingPushed();
});

// --- show --------------------------------------------------------------------

it('returns the audit show page', function (): void {
    $audit = Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->create();

    $this->get(route('audits.show', $audit))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('audits/show')->where('canDelete', true));
});

it('shows finding statistics separately for each scan date', function (): void {
    $olderScan = Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'total_violations' => 2,
        'completed_at' => '2026-03-01 10:00:00',
    ]);
    $newerScan = Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'total_violations' => 2,
        'completed_at' => '2026-03-02 10:00:00',
    ]);

    foreach ([
        [$olderScan, FindingSeverity::CRITICAL],
        [$olderScan, FindingSeverity::INFO],
        [$newerScan, FindingSeverity::SERIOUS],
        [$newerScan, FindingSeverity::MINOR],
    ] as [$scan, $severity]) {
        Finding::factory()->create([
            'agency_id' => $this->agency->id,
            'property_id' => $this->property->id,
            'scan_id' => $scan->id,
            'severity' => $severity,
        ]);
    }

    Finding::factory()->create([
        'agency_id' => $this->agency->id,
        'property_id' => $this->property->id,
        'scan_id' => $newerScan->id,
        'severity' => FindingSeverity::CRITICAL,
        'rule_key' => 'sr-screen-reader-label',
    ]);

    $pdf = PdfDocument::factory()
        ->for($this->agency)
        ->for($this->property)
        ->for($newerScan)
        ->create([
            'status' => PdfScanStatus::Completed,
            'violation_count' => 2,
            'filename' => 'accessibility-guide.pdf',
        ]);
    $pdf->violations()->createMany([
        [
            'rule_key' => 'pdf/untagged',
            'severity' => FindingSeverity::SERIOUS,
            'description' => 'The PDF is missing document tags.',
        ],
        [
            'rule_key' => 'pdf/no-title',
            'severity' => FindingSeverity::MODERATE,
            'description' => 'The PDF has no document title.',
        ],
    ]);

    $audit = Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->create([
            'source_scan_ids' => [$olderScan->id, $newerScan->id],
            'summary_statistics' => [
                'count_basis' => 'findings',
                'total_issues' => 4,
                'info' => 1,
            ],
        ]);

    $this->get(route('audits.show', $audit))
        ->assertInertia(fn ($page) => $page
            ->has('audit.scan_statistics', 2)
            ->where('audit.scan_statistics.0.scan_id', $newerScan->id)
            ->where('audit.scan_statistics.0.scan_date', 'March 2, 2026')
            ->where('audit.scan_statistics.0.total_issues', 2)
            ->where('audit.scan_statistics.0.serious', 1)
            ->where('audit.scan_statistics.0.minor', 1)
            ->where('audit.screen_reader_statistics.0.total_issues', 1)
            ->where('audit.screen_reader_statistics.0.critical', 1)
            ->where('audit.pdf_statistics.0.pdf_count', 1)
            ->where('audit.pdf_statistics.0.violation_count', 2)
            ->where('audit.pdf_statistics.0.documents.0.filename', 'accessibility-guide.pdf')
            ->where('audit.pdf_statistics.0.documents.0.violation_count', 2)
            ->missing('audit.pdf_statistics.0.documents.0.status')
            ->missing('audit.pdf_statistics.0.documents.0.violations')
            ->where('audit.scan_statistics.1.scan_id', $olderScan->id)
            ->where('audit.scan_statistics.1.total_issues', 2)
            ->where('audit.scan_statistics.1.critical', 1)
            ->missing('audit.summary_statistics.info'));
});

it('counts distinct problems once per rule and element within a scan', function (): void {
    $scan = Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'total_violations' => 3,
        'completed_at' => '2026-03-01 10:00:00',
    ]);

    foreach ([
        ['color-contrast', '.footer a', 'https://example.test/a'],
        ['color-contrast', '.footer a', 'https://example.test/b'],
        ['color-contrast', '.header a', 'https://example.test/a'],
        ['sr-screen-reader-label', '.footer a', 'https://example.test/a'],
    ] as [$rule, $element, $url]) {
        Finding::factory()->create([
            'agency_id' => $this->agency->id,
            'property_id' => $this->property->id,
            'scan_id' => $scan->id,
            'rule_key' => $rule,
            'element_identifier' => $element,
            'page_url' => $url,
            'fingerprint' => Finding::fingerprintFor($rule, $element, $url),
        ]);
    }

    $audit = Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->create(['source_scan_ids' => [$scan->id]]);

    $this->get(route('audits.show', $audit))
        ->assertInertia(fn ($page) => $page
            ->where('audit.scan_statistics.0.total_issues', 3)
            ->where('audit.scan_statistics.0.distinct_problems', 2));
});

it('does not allow viewers to delete from the audit show page', function (): void {
    $audit = Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->create();
    $viewer = User::factory()
        ->withRole(UserRoleEnum::Viewer, agencyId: $this->agency->id, orgId: $this->organization->id)
        ->create(['agency_id' => $this->agency->id]);

    $this->actingAs($viewer)
        ->get(route('audits.show', $audit))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('canDelete', false));
});

it('returns 404 when viewing an audit from another agency', function (): void {
    $otherAudit = Audit::factory()->create();

    $this->get(route('audits.show', $otherAudit))->assertNotFound();
});

// --- destroy -----------------------------------------------------------------

it('deletes an audit and redirects to index', function (): void {
    $audit = Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->create();

    $this->delete(route('audits.destroy', $audit))
        ->assertRedirect(route('audits.index'));

    $this->assertDatabaseMissing('audits', ['id' => $audit->id]);
});

it('returns 404 when deleting an audit from another agency', function (): void {
    $otherAudit = Audit::factory()->create();

    $this->delete(route('audits.destroy', $otherAudit))->assertNotFound();
});

// --- export ------------------------------------------------------------------

it('exports a completed audit as JSON', function (): void {
    $audit = Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->create();

    $this->get(route('audits.export', ['audit' => $audit, 'format' => 'json']))
        ->assertOk()
        ->assertHeader('Content-Type', 'application/json');
});

it('exports a completed audit as CSV', function (): void {
    $audit = Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->create();
    $scan = Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    $pdf = PdfDocument::factory()
        ->for($this->agency)
        ->for($this->property)
        ->for($scan)
        ->create([
            'status' => PdfScanStatus::Completed,
            'filename' => 'guide.pdf',
            'violation_count' => 1,
        ]);
    $pdf->violations()->create([
        'rule_key' => 'pdf/untagged',
        'severity' => FindingSeverity::SERIOUS,
        'description' => 'PDF is missing tags.',
    ]);
    $audit->update(['source_scan_ids' => [$scan->id]]);

    $response = $this->get(route('audits.export', ['audit' => $audit, 'format' => 'csv']))
        ->assertOk()
        ->assertHeader('Content-Type', 'text/csv; charset=UTF-8');

    $csv = $response->streamedContent();
    $rows = array_map('str_getcsv', array_filter(explode("\n", $csv)));
    $pdfRows = array_values(array_filter($rows, fn (array $row): bool => $row[0] === 'PDF'));

    expect($pdfRows)->toHaveCount(1)
        ->and($pdfRows[0])->toContain('guide.pdf')
        ->and($pdfRows[0])->toContain('PDF violations: 1')
        ->and($pdfRows[0][1])->toBe('')
        ->and($csv)->not->toContain('pdf/untagged');
});

it('exports a completed audit as a PDF attachment', function (): void {
    $audit = Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->create();

    $this->mock(PdfRenderer::class)
        ->shouldReceive('render')
        ->once()
        ->andReturn('%PDF-1.7 test document');

    $this->get(route('audits.export', ['audit' => $audit, 'format' => 'pdf']))
        ->assertOk()
        ->assertHeader('Content-Type', 'application/pdf')
        ->assertHeader('Content-Disposition')
        ->assertHeader('X-Content-Type-Options', 'nosniff')
        ->assertSee('%PDF-1.7 test document');
});

it('exports a completed audit as standalone accessible HTML', function (): void {
    $this->freezeTime();

    $audit = Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->create();
    $scan = Scan::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'total_violations' => 1,
        'completed_at' => '2026-03-03 10:00:00',
    ]);
    Finding::factory()->create([
        'agency_id' => $this->agency->id,
        'property_id' => $this->property->id,
        'scan_id' => $scan->id,
        'severity' => FindingSeverity::INFO,
    ]);
    Finding::factory()->create([
        'agency_id' => $this->agency->id,
        'property_id' => $this->property->id,
        'scan_id' => $scan->id,
        'severity' => FindingSeverity::SERIOUS,
        'rule_key' => 'sr-screen-reader-name',
    ]);
    $pdf = PdfDocument::factory()
        ->for($this->agency)
        ->for($this->property)
        ->for($scan)
        ->create([
            'status' => PdfScanStatus::Completed,
            'violation_count' => 1,
            'filename' => 'guide.pdf',
        ]);
    $pdf->violations()->create([
        'rule_key' => 'pdf/untagged',
        'severity' => FindingSeverity::SERIOUS,
        'description' => 'PDF is missing tags.',
        'page_number' => 2,
    ]);
    $audit->update([
        'source_scan_ids' => [$scan->id],
        'compliance_status' => ['wcag_a' => 'pass'],
    ]);

    $this->mock(PdfRenderer::class)->shouldNotReceive('render');

    $response = $this->get(route('audits.export', ['audit' => $audit, 'format' => 'html']))
        ->assertOk()
        ->assertHeader('Content-Type', 'text/html; charset=utf-8')
        ->assertHeader('Content-Disposition', 'attachment; filename="audit-'.$audit->id.'-'.now()->format('Y-m-d').'.html"');

    expect($response->getContent())
        ->toContain('<html lang="en"')
        ->toContain('<main')
        ->toContain('scope="row"')
        ->toContain('Finding statistics')
        ->toContain('March 3, 2026 (scan #'.$scan->id.')')
        ->toContain('Screen reader violations')
        ->toContain('PDFs and violations')
        ->toContain('guide.pdf')
        ->toContain('WCAG Compliance')
        ->not->toContain('pdf/untagged')
        ->not->toContain('Informational')
        ->not->toContain('This AI assessment is not a conformance determination.')
        ->not->toContain('<script');
});

// --- show: trend prop --------------------------------------------------------

it('includes trend data for a completed audit', function (): void {
    $audit = Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->create();

    $this->get(route('audits.show', $audit))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('audits/show')
            ->has('trend')
        );
});

it('passes null trend for a non-completed audit', function (): void {
    $audit = Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->create(['status' => AuditStatus::Pending]);

    $this->get(route('audits.show', $audit))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('trend', null)
        );
});

// --- dashboard ---------------------------------------------------------------

it('returns the audit dashboard page', function (): void {
    $this->get(route('audits.dashboard'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('audits/dashboard'));
});

it('only returns completed audits from own agency on the dashboard', function (): void {
    // Other agency audit — should be excluded by global scope
    Audit::factory()->completed()->create();

    Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->count(2)
        ->create();

    $this->get(route('audits.dashboard'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->has('audits.data', 2));
});

it('filters dashboard audits by property before pagination and preserves the filter', function (): void {
    $otherProperty = Property::factory()->for($this->agency)->for($this->organization)->create();
    Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($this->property)
        ->completed()
        ->count(13)
        ->create();
    Audit::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->for($otherProperty)
        ->completed()
        ->create();

    $this->get(route('audits.dashboard', ['property_id' => $this->property->id]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('selectedPropertyId', $this->property->id)
            ->where('audits.total', 13)
            ->has('audits.data', 12)
            ->where('audits.data.0.property.id', $this->property->id)
            ->where('audits.last_page', 2)
            ->where('audits.next_page_url', fn (string $url) => str_contains($url, 'property_id='.$this->property->id))
        );

    $this->get(route('audits.dashboard', ['property_id' => $this->property->id, 'page' => 2]))
        ->assertInertia(fn ($page) => $page
            ->has('audits.data', 1)
            ->where('audits.data.0.property.id', $this->property->id)
        );

    $this->get(route('audits.dashboard'))
        ->assertInertia(fn ($page) => $page
            ->where('selectedPropertyId', null)
            ->where('audits.total', 14)
        );

    $this->get(route('audits.dashboard', ['property_id' => $otherProperty->id]))
        ->assertInertia(fn ($page) => $page
            ->where('audits.total', 1)
            ->where('audits.data.0.property.id', $otherProperty->id)
        );

    $emptyProperty = Property::factory()->for($this->agency)->for($this->organization)->create();
    $this->get(route('audits.dashboard', ['property_id' => $emptyProperty->id]))
        ->assertInertia(fn ($page) => $page
            ->where('selectedPropertyId', $emptyProperty->id)
            ->has('audits.data', 0)
        );
});
