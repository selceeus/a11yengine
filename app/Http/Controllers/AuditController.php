<?php

namespace App\Http\Controllers;

use App\Concerns\Exportable;
use App\Domain\Audits\CompareAuditTrends;
use App\Domain\Audits\GatherAuditContext;
use App\Domain\Scans\ScanConfig;
use App\Enums\AuditStatus;
use App\Enums\ShareableReportType;
use App\Http\Requests\StoreAuditRequest;
use App\Jobs\GenerateAiAuditJob;
use App\Models\Audit;
use App\Models\Property;
use App\Models\Scan;
use App\Services\ShareLinkService;
use App\Support\CsvFormulaSanitizer;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response as InertiaResponse;

class AuditController extends Controller
{
    use AuthorizesRequests;
    use Exportable;

    public function __construct(
        private readonly CompareAuditTrends $trends,
        private readonly GatherAuditContext $auditContext,
    ) {}

    public function index(Request $request): InertiaResponse
    {
        $this->authorize('viewAny', Audit::class);

        $propertyId = $request->query('property_id');
        $search = $request->query('search');
        $status = $request->query('status');
        $filters = [
            'property_id' => is_string($propertyId) && ctype_digit($propertyId) ? $propertyId : '',
            'search' => is_string($search) ? trim($search) : '',
            'status' => is_string($status) && AuditStatus::tryFrom($status) ? $status : '',
        ];

        $audits = Audit::query()
            ->with('property:id,name')
            ->when($filters['property_id'] !== '', fn ($query) => $query->where('property_id', $filters['property_id']))
            ->when($filters['search'] !== '', fn ($query) => $query->whereLike('title', '%'.$filters['search'].'%'))
            ->when($filters['status'] !== '', fn ($query) => $query->where('status', $filters['status']))
            ->latest()
            ->paginate(20)
            ->withQueryString();

        $properties = Property::query()
            ->select(['id', 'name'])
            ->orderBy('name')
            ->get();

        return Inertia::render('audits/index', [
            'audits' => $audits,
            'properties' => $properties,
            'filters' => $filters,
        ]);
    }

    public function store(StoreAuditRequest $request): RedirectResponse
    {
        $property = Property::findOrFail($request->integer('property_id'));

        $this->authorize('create', [Audit::class, $property]);

        $title = $request->string('title')->toString() ?: 'Audit — '.$property->name.' — '.now()->format('M j, Y');

        $audit = Audit::create([
            'agency_id' => Auth::user()->agency_id,
            'organization_id' => $property->organization_id,
            'property_id' => $property->id,
            'title' => $title,
            'source_scan_ids' => $request->input('scan_ids') ?? [],
            'status' => AuditStatus::Pending,
        ]);

        dispatch(new GenerateAiAuditJob($audit));

        return redirect()->route('audits.show', $audit);
    }

    public function show(Audit $audit, Request $request, ShareLinkService $shareLinks): InertiaResponse
    {
        $this->authorize('view', $audit);

        $audit->load('property:id,name,base_url');

        $trend = $audit->status === AuditStatus::Completed
            ? $this->trends->handle($audit)
            : null;
        $type = ShareableReportType::Audit;
        $canManageShareLinks = $shareLinks->canManage($request->user(), $type, $audit);

        return Inertia::render('audits/show', [
            'audit' => $this->formatAudit($audit, true),
            'trend' => $trend,
            'canDelete' => $request->user()->can('delete', $audit),
            'canManageShareLinks' => $canManageShareLinks,
            'canCreateShareLink' => $canManageShareLinks && $type->isReady($audit),
            'shareLinks' => $canManageShareLinks ? $shareLinks->managerLinks($type, $audit) : [],
            'shareUrl' => session()->pull('shared_link_url'),
            'defaultExpiryDate' => today()->addDays(30)->toDateString(),
        ]);
    }

    public function dashboard(Request $request): InertiaResponse
    {
        $this->authorize('viewAny', Audit::class);

        $propertyId = $request->filled('property_id') ? $request->integer('property_id') : null;

        $audits = Audit::query()
            ->with('property:id,name')
            ->where('status', AuditStatus::Completed)
            ->when($propertyId !== null, fn ($query) => $query->where('property_id', $propertyId))
            ->latest('generated_at')
            ->paginate(12)
            ->withQueryString();

        $properties = Property::query()
            ->select(['id', 'name'])
            ->orderBy('name')
            ->get();

        $auditsWithTrend = $audits->through(function (Audit $audit): array {
            $formatted = $this->formatAudit($audit);
            $trend = $this->trends->handle($audit, 30);
            $formatted['score_delta'] = $trend['score_delta'];
            $formatted['trend_direction'] = $trend['trend_direction'];

            return $formatted;
        });

        return Inertia::render('audits/dashboard', [
            'audits' => $auditsWithTrend,
            'properties' => $properties,
            'selectedPropertyId' => $propertyId,
        ]);
    }

    public function destroy(Audit $audit): RedirectResponse
    {
        $this->authorize('delete', $audit);

        $audit->delete();

        return redirect()->route('audits.index');
    }

    public function export(Request $request, Audit $audit, string $format): Response|\Illuminate\Http\JsonResponse|\Symfony\Component\HttpFoundation\StreamedResponse
    {
        $this->authorize('view', $audit);

        return match ($format) {
            'json' => $this->exportJson($audit),
            'csv' => $this->exportCsv($audit),
            default => $this->exportDocument(
                'audits.pdf',
                [
                    'audit' => $audit,
                    'wcagStandards' => $this->wcagStandards($audit),
                    ...$this->reportStatistics($audit),
                ],
                'audit-'.$audit->id.'-'.now()->format('Y-m-d'),
                $format,
                $audit,
                $audit->title,
                'audit',
            ),
        };
    }

    private function exportJson(Audit $audit): \Illuminate\Http\JsonResponse
    {
        $filename = 'audit-'.$audit->id.'-'.now()->format('Y-m-d').'.json';

        return response()->json([
            ...$this->formatAudit($audit, true),
            'wcag_standards' => $this->wcagStandards($audit),
        ])
            ->withHeaders(['Content-Disposition' => "attachment; filename=\"{$filename}\""]);
    }

    private function exportCsv(Audit $audit): \Symfony\Component\HttpFoundation\StreamedResponse
    {
        $filename = 'audit-'.$audit->id.'-'.now()->format('Y-m-d').'.csv';

        return response()->streamDownload(function () use ($audit): void {
            $handle = fopen('php://output', 'w');

            CsvFormulaSanitizer::writeRow($handle, ['Type', 'Priority/Severity', 'Title', 'Description', 'Details', 'WCAG Standard']);
            $wcagStandards = implode(', ', $this->wcagStandards($audit)) ?: 'Not captured';
            $statistics = $this->reportStatistics($audit);

            foreach ($statistics['scanStatistics'] as $scan) {
                CsvFormulaSanitizer::writeRow($handle, [
                    'Scan total',
                    '',
                    'Scan #'.$scan['scan_id'].' — '.$scan['scan_date'],
                    'Total violations: '.$scan['total_issues'].'; Distinct problems: '.$scan['distinct_problems'],
                    'Critical: '.$scan['critical'].'; Serious: '.$scan['serious'].'; Moderate: '.$scan['moderate'].'; Minor: '.$scan['minor'],
                    $wcagStandards,
                ]);
            }

            foreach ($statistics['screenReaderStatistics'] as $scan) {
                CsvFormulaSanitizer::writeRow($handle, [
                    'Screen reader',
                    '',
                    'Scan #'.$scan['scan_id'].' — '.$scan['scan_date'],
                    'Total violations: '.$scan['total_issues'],
                    'Critical: '.$scan['critical'].'; Serious: '.$scan['serious'].'; Moderate: '.$scan['moderate'].'; Minor: '.$scan['minor'],
                    $wcagStandards,
                ]);
            }

            foreach ($statistics['pdfStatistics'] as $scan) {
                foreach ($scan['documents'] as $document) {
                    CsvFormulaSanitizer::writeRow($handle, [
                        'PDF',
                        '',
                        $document['filename'] ?? $document['url'],
                        'Scan #'.$scan['scan_id'].' — '.$scan['scan_date'],
                        'PDF violations: '.($document['violation_count'] ?? 'Not available'),
                        $wcagStandards,
                    ]);
                }
            }

            foreach ($audit->top_risks ?? [] as $risk) {
                CsvFormulaSanitizer::writeRow($handle, ['Top Risk', $risk['severity'] ?? '', $risk['title'] ?? '', $risk['impact'] ?? '', 'Occurrences: '.($risk['occurrences'] ?? ''), $wcagStandards]);
            }

            foreach ($audit->issue_details ?? [] as $issue) {
                CsvFormulaSanitizer::writeRow($handle, ['Issue', $issue['severity'] ?? '', $issue['title'] ?? '', $issue['description'] ?? '', $issue['remediation_hint'] ?? '', $wcagStandards]);
            }

            foreach ($audit->remediations ?? [] as $rem) {
                CsvFormulaSanitizer::writeRow($handle, ['Remediation', $rem['priority'] ?? '', $rem['title'] ?? '', $rem['description'] ?? '', implode(' | ', $rem['steps'] ?? []), $wcagStandards]);
            }

            fclose($handle);
        }, $filename, ['Content-Type' => 'text/csv']);
    }

    /**
     * @return array<string, mixed>
     */
    private function formatAudit(Audit $audit, bool $includeScanStatistics = false): array
    {
        $statistics = $includeScanStatistics
            ? $this->reportStatistics($audit)
            : [
                'scanStatistics' => [],
                'screenReaderStatistics' => [],
                'pdfStatistics' => [],
            ];

        return [
            'id' => $audit->id,
            'title' => $audit->title,
            'status' => $audit->status->value,
            'overall_score' => $audit->overall_score,
            'executive_summary' => $audit->executive_summary,
            'compliance_status' => $audit->compliance_status,
            'top_risks' => $audit->top_risks,
            'issue_details' => $audit->issue_details,
            'remediations' => $audit->remediations,
            'legal_precedents' => $audit->legal_precedents ?? [],
            'scan_statistics' => $statistics['scanStatistics'],
            'screen_reader_statistics' => $statistics['screenReaderStatistics'],
            'pdf_statistics' => $statistics['pdfStatistics'],
            'error_message' => $audit->error_message,
            'generated_at' => $audit->generated_at?->toIso8601String(),
            'created_at' => $audit->created_at?->toIso8601String(),
            'property' => $audit->property ? [
                'id' => $audit->property->id,
                'name' => $audit->property->name,
                'base_url' => $audit->property->base_url ?? null,
            ] : null,
        ];
    }

    /**
     * @return array{
     *     scanStatistics: list<array<string, mixed>>,
     *     screenReaderStatistics: list<array<string, mixed>>,
     *     pdfStatistics: list<array<string, mixed>>
     * }
     */
    private function reportStatistics(Audit $audit): array
    {
        return [
            'scanStatistics' => $this->auditContext->findingStatisticsByScan(
                $audit->property_id,
                $audit->source_scan_ids ?? [],
            ),
            'screenReaderStatistics' => $this->auditContext->screenReaderStatisticsByScan(
                $audit->property_id,
                $audit->source_scan_ids ?? [],
            ),
            'pdfStatistics' => $this->auditContext->pdfStatisticsByScan(
                $audit->property_id,
                $audit->source_scan_ids ?? [],
            ),
        ];
    }

    /**
     * @return list<string>
     */
    private function wcagStandards(Audit $audit): array
    {
        return Scan::withoutGlobalScopes()
            ->where('agency_id', $audit->agency_id)
            ->whereIn('id', $audit->source_scan_ids ?? [])
            ->get(['scan_config'])
            ->map(fn (Scan $scan): string => ScanConfig::fromArray($scan->scan_config ?? [])->wcagVersionLabel())
            ->unique()
            ->values()
            ->all();
    }
}
