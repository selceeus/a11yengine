<?php

namespace App\Http\Controllers;

use App\Actions\Governance\CreateGovernanceReport;
use App\Concerns\Exportable;
use App\Domain\Scans\ScanConfig;
use App\Enums\ShareableReportType;
use App\Http\Requests\StoreGovernanceReportRequest;
use App\Models\GovernanceReport;
use App\Models\Property;
use App\Models\Scan;
use App\Services\ShareLinkService;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class GovernanceReportController extends Controller
{
    use AuthorizesRequests;
    use Exportable;

    public function index(): Response
    {
        $this->authorize('viewAny', GovernanceReport::class);

        $reports = GovernanceReport::query()
            ->with(['property:id,name,base_url'])
            ->latest()
            ->get();

        $properties = Property::query()
            ->select(['id', 'name', 'base_url'])
            ->orderBy('name')
            ->get();

        return Inertia::render('governance/index', [
            'reports' => $reports->map(fn (GovernanceReport $report) => [
                'id' => $report->id,
                'report_scope' => $report->report_scope,
                'period_from' => $report->period_from->toDateString(),
                'period_to' => $report->period_to->toDateString(),
                'status' => $report->status->value,
                'is_scheduled' => $report->is_scheduled,
                'generated_at' => $report->generated_at?->toIso8601String(),
                'error_message' => $report->error_message,
                'property' => $report->property ? [
                    'id' => $report->property->id,
                    'name' => $report->property->name,
                    'base_url' => $report->property->base_url,
                ] : null,
            ]),
            'properties' => $properties->map(fn (Property $property) => [
                'id' => $property->id,
                'name' => $property->name,
                'base_url' => $property->base_url,
            ]),
        ]);
    }

    public function store(StoreGovernanceReportRequest $request, CreateGovernanceReport $action): RedirectResponse
    {
        $user = $request->user();
        $validated = $request->validated();

        $propertyId = $validated['property_id'] ?? null;

        if ($propertyId !== null) {
            $property = Property::query()->findOrFail($propertyId);
            $this->authorize('create', [GovernanceReport::class, $property]);
            $organizationId = $property->organization_id;
            $agencyId = $property->agency_id;
        } else {
            $this->authorize('create', GovernanceReport::class);
            $agencyId = $user->agency_id;
            $organizationId = null;
        }

        $report = $action->handle([
            'agency_id' => $agencyId,
            'organization_id' => $organizationId,
            'property_id' => $propertyId,
            'report_scope' => $validated['report_scope'],
            'period_from' => $validated['period_from'],
            'period_to' => $validated['period_to'],
        ]);

        return redirect()->route('governance.show', $report);
    }

    public function show(GovernanceReport $report, Request $request, ShareLinkService $shareLinks): Response
    {
        $this->authorize('view', $report);

        $report->load(['property:id,name,base_url', 'agency:id,name']);
        $type = ShareableReportType::Governance;
        $canManageShareLinks = $shareLinks->canManage($request->user(), $type, $report);

        return Inertia::render('governance/show', [
            'report' => [
                'id' => $report->id,
                'report_scope' => $report->report_scope,
                'period_from' => $report->period_from->toDateString(),
                'period_to' => $report->period_to->toDateString(),
                'status' => $report->status->value,
                'is_scheduled' => $report->is_scheduled,
                'generated_at' => $report->generated_at?->toIso8601String(),
                'error_message' => $report->error_message,
                'executive_narrative' => $report->executive_narrative,
                'summary_cards' => $report->summary_cards ?? [],
                'risk_trend' => $report->risk_trend ?? [],
                'severity_breakdown' => $report->severity_breakdown ?? [],
                'remediation_progress' => $report->remediation_progress ?? [],
                'compliance_status' => $report->compliance_status ?? [],
                'legal_risk_rating' => $report->legal_risk_rating,
                'legal_precedents' => $report->legal_precedents ?? [],
                'recommendations' => $report->recommendations ?? [],
                'property' => $report->property ? [
                    'id' => $report->property->id,
                    'name' => $report->property->name,
                    'base_url' => $report->property->base_url,
                ] : null,
                'agency' => $report->agency ? [
                    'id' => $report->agency->id,
                    'name' => $report->agency->name,
                ] : null,
            ],
            'canManageShareLinks' => $canManageShareLinks,
            'canCreateShareLink' => $canManageShareLinks && $type->isReady($report),
            'shareLinks' => $canManageShareLinks ? $shareLinks->managerLinks($type, $report) : [],
            'shareUrl' => session()->pull('shared_link_url'),
            'defaultExpiryDate' => today()->addDays(30)->toDateString(),
        ]);
    }

    public function destroy(GovernanceReport $report): RedirectResponse
    {
        $this->authorize('delete', $report);

        $report->delete();

        return redirect()->route('governance.index');
    }

    public function export(Request $request, GovernanceReport $report, string $format): \Illuminate\Http\JsonResponse|\Symfony\Component\HttpFoundation\StreamedResponse|\Illuminate\Http\Response
    {
        $this->authorize('view', $report);

        $report->load(['property:id,name,base_url', 'agency:id,name']);
        $wcagStandards = $this->wcagStandards($report);
        $wcagStandardLabel = implode(', ', $wcagStandards) ?: 'Not captured';

        $filename = 'governance-report-'.$report->id.'-'.now()->format('Y-m-d');

        return match ($format) {
            'json' => $this->exportJson([
                'id' => $report->id,
                'report_scope' => $report->report_scope,
                'period_from' => $report->period_from->toDateString(),
                'period_to' => $report->period_to->toDateString(),
                'wcag_standards' => $wcagStandards,
                'executive_narrative' => $report->executive_narrative,
                'risk_trend' => $report->risk_trend,
                'severity_breakdown' => $report->severity_breakdown,
                'remediation_progress' => $report->remediation_progress,
                'compliance_status' => $report->compliance_status,
                'legal_risk_rating' => $report->legal_risk_rating,
                'legal_precedents' => $report->legal_precedents,
                'recommendations' => $report->recommendations,
                'summary_cards' => $report->summary_cards,
                'generated_at' => $report->generated_at?->toIso8601String(),
            ], $filename.'.json'),
            'csv' => $this->exportCsv(
                collect($report->recommendations ?? [])->map(fn (array $rec) => [
                    $rec['priority'] ?? '',
                    $rec['title'] ?? '',
                    $rec['category'] ?? '',
                    $rec['rationale'] ?? '',
                    $rec['action'] ?? '',
                    $rec['due_by_quarter'] ?? '',
                    $wcagStandardLabel,
                ])->all(),
                ['Priority', 'Title', 'Category', 'Rationale', 'Action', 'Due By Quarter', 'WCAG Standard'],
                $filename.'.csv'
            ),
            default => $this->exportDocument(
                'governance-reports.pdf',
                [
                    'report' => $report,
                    'wcagStandardLabel' => $wcagStandardLabel,
                ],
                $filename,
                $format,
                $report,
                'Governance Report #'.$report->id,
                'governance_report',
            ),
        };
    }

    /**
     * @return list<string>
     */
    private function wcagStandards(GovernanceReport $report): array
    {
        $scans = Scan::withoutGlobalScopes()
            ->where('agency_id', $report->agency_id)
            ->whereDate('completed_at', '>=', $report->period_from)
            ->whereDate('completed_at', '<=', $report->period_to)
            ->when($report->property_id !== null, fn ($query) => $query->where('property_id', $report->property_id))
            ->when($report->organization_id !== null, fn ($query) => $query->where('organization_id', $report->organization_id))
            ->get(['scan_config']);

        return $scans
            ->map(fn (Scan $scan): string => ScanConfig::fromArray($scan->scan_config ?? [])->wcagVersionLabel())
            ->unique()
            ->values()
            ->all();
    }
}
