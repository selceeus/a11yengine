<?php

namespace App\Http\Controllers;

use App\Concerns\Exportable;
use App\Domain\Scans\QueueScan;
use App\Domain\Scans\ScanConfig;
use App\Enums\ScanPageStatus;
use App\Enums\ScanStatus;
use App\Http\Requests\ListScansRequest;
use App\Http\Requests\StoreScanRequest;
use App\Models\Finding;
use App\Models\LighthouseResult;
use App\Models\PdfDocument;
use App\Models\Property;
use App\Models\Scan;
use App\Models\ScanMetric;
use App\Services\PdfScannerHealthService;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class ScanController extends Controller
{
    use AuthorizesRequests;
    use Exportable;

    public function __construct(
        private readonly PdfScannerHealthService $pdfScannerHealth,
    ) {}

    public function index(ListScansRequest $request): Response
    {
        $this->authorize('viewAny', Scan::class);

        $filters = [
            'search' => $request->string('search')->trim()->toString(),
            'property' => $request->string('property', 'all')->toString(),
            'status' => $request->string('status', 'all')->toString(),
        ];

        $scanQuery = Scan::query()
            ->when(
                $propertyIds = request()->user()->accessiblePropertyIds(),
                fn ($q) => $q->whereIn('property_id', $propertyIds),
                fn ($q) => $propertyIds === null ? $q : $q->whereRaw('1 = 0'),
            )
            ->when($filters['search'] !== '', fn ($q) => $q->whereHas('property', fn ($propertyQuery) => $propertyQuery
                ->where(fn ($query) => $query
                    ->whereRaw('LOWER(name) like ?', ['%'.mb_strtolower($filters['search']).'%'])
                    ->orWhereRaw('LOWER(base_url) like ?', ['%'.mb_strtolower($filters['search']).'%']))))
            ->when($filters['property'] !== 'all', fn ($q) => $filters['property'] === 'unknown'
                ? $q->whereDoesntHave('property')
                : $q->where('property_id', $filters['property']))
            ->when($filters['status'] !== 'all', fn ($q) => $q->where('status', $filters['status']));

        $scanCount = (clone $scanQuery)->count();
        $propertyNameQuery = Property::query()->selectRaw('LOWER(name)')
            ->whereColumn('properties.id', 'scans.property_id');
        $propertyGroups = (clone $scanQuery)
            ->select('property_id')
            ->selectSub($propertyNameQuery, 'property_name')
            ->groupBy('property_id')
            ->orderByRaw('property_id IS NULL')
            ->orderBy('property_name')
            ->orderBy('property_id')
            ->paginate(25)
            ->withQueryString();

        $groupIds = $propertyGroups->pluck('property_id');
        $scans = (clone $scanQuery)
            ->with('property:id,name,base_url')
            ->where(fn ($query) => $query
                ->whereIn('property_id', $groupIds->filter(fn ($id) => $id !== null))
                ->when($groupIds->contains(null), fn ($query) => $query->orWhereNull('property_id')))
            ->orderByRaw('property_id IS NULL')
            ->orderBy($propertyNameQuery)
            ->orderBy('property_id')
            ->latest()
            ->orderByDesc('id')
            ->get();

        $properties = Property::query()
            ->select(['id', 'name', 'base_url', 'organization_id', 'scan_config'])
            ->when(
                $propertyIds,
                fn ($q) => $q->whereIn('id', $propertyIds),
                fn ($q) => $propertyIds === null ? $q : $q->whereRaw('1 = 0'),
            )
            ->orderBy('name')
            ->get()
            ->map(function (Property $property): array {
                $scanConfig = $property->defaultScanConfig()->toArray();

                return [
                    'id' => $property->id,
                    'name' => $property->name,
                    'base_url' => $property->base_url,
                    'max_pages' => $scanConfig['max_pages'],
                    'discover_sitemap' => $scanConfig['discover_sitemap'],
                ];
            });

        return Inertia::render('scans/index', [
            'filters' => $filters,
            'scans' => [
                'data' => $scans->map(fn (Scan $scan) => array_merge($scan->toArray(), [
                    'canDelete' => Gate::allows('delete', $scan),
                ])),
                'total' => $scanCount,
            ],
            'propertyPagination' => [
                'current_page' => $propertyGroups->currentPage(),
                'last_page' => $propertyGroups->lastPage(),
                'prev_page_url' => $propertyGroups->previousPageUrl(),
                'next_page_url' => $propertyGroups->nextPageUrl(),
                'total' => $propertyGroups->total(),
            ],
            'properties' => $properties,
        ]);
    }

    public function destroy(Scan $scan): RedirectResponse
    {
        $this->authorize('delete', $scan);

        if (in_array($scan->status, [ScanStatus::Pending, ScanStatus::Running], true)) {
            return back()->withErrors(['scan' => 'Cannot delete a scan that is pending or running.']);
        }

        $scan->delete();

        return redirect()->route('scans.index');
    }

    public function store(StoreScanRequest $request, QueueScan $queueScan): RedirectResponse
    {
        $property = Property::findOrFail($request->validated()['property_id']);

        $this->authorize('create', [Scan::class, $property]);

        $scan = $queueScan->handle(
            property: $property,
            targetUrl: $request->validated('target_url'),
            journeyId: $request->validated('scan_journey_id'),
            options: $request->validated('scan_config') ?? [],
            actionsAcknowledged: $request->boolean('actions_acknowledged'),
            expectedJourneyFingerprint: $request->validated('journey_fingerprint'),
        );

        return redirect()->route('scans.show', $scan);
    }

    public function show(Scan $scan): Response
    {
        $this->authorize('view', $scan);

        $scan->load([
            'property:id,name,base_url',
            'scanJourney:id,name',
            'scanJourney.steps' => fn ($q) => $q->orderBy('position'),
            'scanPages' => fn ($q) => $q->select(['id', 'scan_id', 'url', 'violations_count', 'status'])->orderByDesc('violations_count'),
            'pdfDocuments' => fn ($q) => $q->orderByDesc('created_at'),
        ]);

        if (in_array($scan->status, [ScanStatus::Pending, ScanStatus::Running], true)) {
            $scan->pages_discovered = $scan->scanPages->count() ?: null;
            $scan->pages_scanned = $scan->scanPages
                ->filter(fn ($p) => $p->status === ScanPageStatus::Scanned || $p->status === ScanPageStatus::Failed)
                ->count() ?: null;
        }

        $severityBreakdown = Finding::query()
            ->where('scan_id', $scan->id)
            ->contributesToScanTotal()
            ->select('severity', DB::raw('count(*) as count'))
            ->groupBy('severity')
            ->orderByDesc('count')
            ->get()
            ->map(fn ($row) => [
                'severity' => $row->severity->value,
                'count' => $row->count,
            ]);

        $topRules = Finding::query()
            ->where('scan_id', $scan->id)
            ->contributesToScanTotal()
            ->select('rule_key', DB::raw('count(*) as count'))
            ->groupBy('rule_key')
            ->orderByDesc('count')
            ->limit(10)
            ->pluck('count', 'rule_key');

        $screenReaderResults = Finding::query()
            ->where('scan_id', $scan->id)
            ->where('rule_key', 'like', 'sr-%')
            ->select('rule_key', 'severity', DB::raw('count(*) as count'))
            ->groupBy('rule_key', 'severity')
            ->orderByDesc('count')
            ->get()
            ->map(fn ($row) => [
                'rule_key' => $row->rule_key,
                'severity' => $row->severity->value,
                'count' => $row->count,
            ]);

        $lighthouseResults = LighthouseResult::query()
            ->where('scan_id', $scan->id)
            ->select([
                'url',
                'form_factor',
                'performance_score',
                'accessibility_score',
                'best_practices_score',
                'seo_score',
                'largest_contentful_paint',
                'first_contentful_paint',
                'total_blocking_time',
                'cumulative_layout_shift',
            ])
            ->orderBy('url')
            ->orderBy('form_factor')
            ->get();

        $delta = null;
        $experiencePillars = null;

        if ($scan->status === ScanStatus::Completed) {
            $metrics = ScanMetric::query()
                ->where('scan_id', $scan->id)
                ->whereIn('metric_name', [
                    'new_issue_count',
                    'resolved_issue_count',
                    'risk_trend',
                    'lighthouse_accessibility_delta',
                    'experience_score',
                    'experience_score_delta',
                    'accessibility_risk_score',
                    'lighthouse_performance_avg',
                    'lighthouse_best_practices_avg',
                    'lighthouse_seo_avg',
                ])
                ->whereNull('page_id')
                ->pluck('metric_value', 'metric_name');

            if ($metrics->has('new_issue_count') || $metrics->has('resolved_issue_count')) {
                $delta = [
                    'new_count' => (int) ($metrics['new_issue_count'] ?? 0),
                    'resolved_count' => (int) ($metrics['resolved_issue_count'] ?? 0),
                    'risk_trend' => isset($metrics['risk_trend']) ? (float) $metrics['risk_trend'] : null,
                    'lighthouse_accessibility_delta' => isset($metrics['lighthouse_accessibility_delta'])
                        ? (float) $metrics['lighthouse_accessibility_delta']
                        : null,
                    'experience_score_delta' => isset($metrics['experience_score_delta'])
                        ? (float) $metrics['experience_score_delta']
                        : null,
                ];
            }

            if ($metrics->has('experience_score')) {
                $experiencePillars = [
                    'experience_score' => (float) $metrics['experience_score'],
                    'accessibility_score' => isset($metrics['accessibility_risk_score'])
                        ? (float) $metrics['accessibility_risk_score']
                        : null,
                    'performance_score' => isset($metrics['lighthouse_performance_avg'])
                        ? (float) $metrics['lighthouse_performance_avg']
                        : null,
                    'best_practices_score' => isset($metrics['lighthouse_best_practices_avg'])
                        ? (float) $metrics['lighthouse_best_practices_avg']
                        : null,
                    'seo_score' => isset($metrics['lighthouse_seo_avg'])
                        ? (float) $metrics['lighthouse_seo_avg']
                        : null,
                ];
            }
        }

        return Inertia::render('scans/show', [
            'scan' => $scan,
            'severityBreakdown' => $severityBreakdown,
            'topRules' => $topRules,
            'screenReaderResults' => $screenReaderResults,
            'lighthouseResults' => $lighthouseResults,
            'delta' => $delta,
            'experiencePillars' => $experiencePillars,
            'pdfDocuments' => $scan->pdfDocuments->map(fn (PdfDocument $doc) => [
                'id' => $doc->id,
                'url' => $doc->url,
                'filename' => $doc->filename,
                'status' => $doc->status->value,
                'violation_count' => $doc->violation_count,
                'scanned_at' => $doc->scanned_at?->toIso8601String(),
            ]),
            'pdfScannerAvailable' => $this->pdfScannerHealth->isAvailable(),
        ]);
    }

    public function export(Request $request, Scan $scan, string $format): \Illuminate\Http\JsonResponse|\Symfony\Component\HttpFoundation\StreamedResponse
    {
        $this->authorize('view', $scan);

        $filename = 'scan-'.$scan->id.'-'.now()->format('Y-m-d');

        $findings = Finding::withoutGlobalScopes()
            ->where('scan_id', $scan->id)
            ->select(['rule_key', 'severity', 'page_url', 'element_identifier', 'message', 'wcag_criteria', 'detected_at'])
            ->get();

        $lighthouseResults = LighthouseResult::withoutGlobalScopes()
            ->where('scan_id', $scan->id)
            ->select(['url', 'form_factor', 'performance_score', 'accessibility_score', 'best_practices_score', 'seo_score', 'first_contentful_paint', 'largest_contentful_paint', 'total_blocking_time', 'cumulative_layout_shift'])
            ->orderBy('url')
            ->orderBy('form_factor')
            ->get();

        if ($format === 'csv') {
            $wcagStandard = ScanConfig::fromArray($scan->scan_config ?? [])->wcagVersionLabel();
            $rows = $findings->map(fn (Finding $f) => [
                $f->rule_key,
                $f->severity->value,
                $f->page_url,
                $f->element_identifier,
                $f->message,
                $f->wcag_criteria,
                $f->detected_at?->toIso8601String(),
                $wcagStandard,
            ])->all();

            return $this->exportCsv(
                $rows,
                ['Rule Key', 'Severity', 'Page URL', 'Element', 'Message', 'WCAG Criteria', 'Detected At', 'WCAG Standard'],
                $filename.'.csv'
            );
        }

        return $this->exportJson([
            'scan_id' => $scan->id,
            'property' => $scan->property?->name,
            'status' => $scan->status->value,
            'wcag_version' => $scan->scan_config['wcag_version'] ?? 'wcag22',
            'wcag_version_label' => ScanConfig::fromArray($scan->scan_config ?? [])->wcagVersionLabel(),
            'findings' => $findings->map(fn (Finding $f) => [
                'rule_key' => $f->rule_key,
                'severity' => $f->severity->value,
                'page_url' => $f->page_url,
                'element_identifier' => $f->element_identifier,
                'message' => $f->message,
                'wcag_criteria' => $f->wcag_criteria,
                'detected_at' => $f->detected_at?->toIso8601String(),
            ])->all(),
            'lighthouse' => $lighthouseResults->map(fn (LighthouseResult $l) => [
                'url' => $l->url,
                'form_factor' => $l->form_factor,
                'performance_score' => $l->performance_score,
                'accessibility_score' => $l->accessibility_score,
                'best_practices_score' => $l->best_practices_score,
                'seo_score' => $l->seo_score,
                'first_contentful_paint' => $l->first_contentful_paint,
                'largest_contentful_paint' => $l->largest_contentful_paint,
                'total_blocking_time' => $l->total_blocking_time,
                'cumulative_layout_shift' => $l->cumulative_layout_shift,
            ])->all(),
        ], $filename.'.json');
    }
}
