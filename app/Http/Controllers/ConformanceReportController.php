<?php

namespace App\Http\Controllers;

use App\Actions\Conformance\CreateConformanceReport;
use App\Concerns\Exportable;
use App\Enums\ActivityLogEvent;
use App\Enums\ConformanceReportStatus;
use App\Enums\ConformanceValue;
use App\Enums\ShareableReportType;
use App\Http\Requests\SaveConformanceReportCriterionRequest;
use App\Http\Requests\StoreConformanceReportRequest;
use App\Models\ConformanceReport;
use App\Models\ConformanceReportCriterion;
use App\Models\Property;
use App\Services\ActivityLogger;
use App\Services\ShareLinkService;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Inertia\Inertia;
use Inertia\Response as InertiaResponse;

class ConformanceReportController extends Controller
{
    use AuthorizesRequests;
    use Exportable;

    public function index(): InertiaResponse
    {
        $this->authorize('viewAny', ConformanceReport::class);

        $reports = ConformanceReport::query()
            ->with('property:id,name,base_url')
            ->latest()
            ->paginate(20)
            ->withQueryString();

        $properties = Property::query()
            ->select(['id', 'name', 'base_url'])
            ->orderBy('name')
            ->get();

        return Inertia::render('conformance-reports/index', [
            'reports' => $reports,
            'properties' => $properties,
            'today' => today()->toDateString(),
        ]);
    }

    public function store(StoreConformanceReportRequest $request, CreateConformanceReport $action): RedirectResponse
    {
        $property = Property::query()->findOrFail($request->validated('property_id'));
        $this->authorize('create', [ConformanceReport::class, $property]);

        $report = $action->handle($property, $request->user(), $request->validated());

        return redirect()->route('conformance-reports.show', $report);
    }

    public function show(ConformanceReport $report, Request $request, ShareLinkService $shareLinks): InertiaResponse
    {
        $this->authorize('view', $report);
        $report->load(['property:id,name,base_url', 'criteria']);
        $type = ShareableReportType::Conformance;
        $canManageShareLinks = $shareLinks->canManage($request->user(), $type, $report);

        return Inertia::render('conformance-reports/show', [
            'report' => [
                'id' => $report->id,
                'product_name' => $report->product_name,
                'product_version' => $report->product_version,
                'edition' => $report->edition,
                'status' => $report->status->value,
                'evaluation_methods' => $report->evaluation_methods,
                'evaluation_date' => $report->evaluation_date->toDateString(),
                'published_at' => $report->published_at?->toIso8601String(),
                'property' => [
                    'id' => $report->property->id,
                    'name' => $report->property->name,
                    'base_url' => $report->property->base_url,
                ],
                'criteria' => $report->criteria->map(fn (ConformanceReportCriterion $criterion) => [
                    'id' => $criterion->id,
                    'criterion' => $criterion->criterion,
                    'level' => $criterion->level,
                    'title' => $criterion->title,
                    'conformance' => $criterion->conformance->value,
                    'remarks' => $criterion->remarks,
                    'auto_suggested' => $criterion->auto_suggested,
                    'issue_count' => $criterion->issue_count,
                    'affected_page_count' => $criterion->affected_page_count,
                ]),
            ],
            'conformanceOptions' => collect(ConformanceValue::cases())->map(fn (ConformanceValue $value) => [
                'value' => $value->value,
                'label' => ucwords(str_replace('_', ' ', $value->value)),
            ]),
            'canEdit' => request()->user()->can('update', $report),
            'canPublish' => request()->user()->can('publish', $report),
            'canManageShareLinks' => $canManageShareLinks,
            'canCreateShareLink' => $canManageShareLinks && $type->isReady($report),
            'shareLinks' => $canManageShareLinks ? $shareLinks->managerLinks($type, $report) : [],
            'shareUrl' => session()->pull('shared_link_url'),
            'defaultExpiryDate' => today()->addDays(30)->toDateString(),
        ]);
    }

    public function updateCriterion(
        SaveConformanceReportCriterionRequest $request,
        ConformanceReport $report,
        ConformanceReportCriterion $criterion,
    ): RedirectResponse {
        $this->authorize('update', $report);
        abort_unless($criterion->conformance_report_id === $report->id, 404);

        $criterion->update([
            ...$request->validated(),
            'auto_suggested' => false,
            'overridden_by' => $request->user()->id,
        ]);

        return back()->with('success', 'Criterion response saved.');
    }

    public function publish(Request $request, ConformanceReport $report): RedirectResponse
    {
        $this->authorize('publish', $report);

        $report->update([
            'status' => ConformanceReportStatus::Published,
            'published_at' => now(),
            'published_by' => $request->user()->id,
        ]);

        return redirect()->route('conformance-reports.show', $report)
            ->with('success', 'Accessibility Conformance Report published.');
    }

    public function export(ConformanceReport $report, string $format): Response
    {
        $this->authorize('view', $report);
        $report->load(['property:id,name,base_url', 'criteria']);

        $data = ['report' => $report];
        $filename = 'accessibility-conformance-report-'.$report->id;

        if ($format === 'html') {
            $response = response(
                view('conformance-reports.pdf', $data)->render(),
                200,
                [
                    'Content-Type' => 'text/html; charset=utf-8',
                    'Content-Disposition' => 'attachment; filename="'.$filename.'.html"',
                    'X-Content-Type-Options' => 'nosniff',
                ],
            );
            $this->logExport($report, $format);

            return $response;
        }

        $response = $this->exportPdf('conformance-reports.pdf', $data, $filename.'.pdf');
        $this->logExport($report, $format);

        return $response;
    }

    private function logExport(ConformanceReport $report, string $format): void
    {
        ActivityLogger::log(
            ActivityLogEvent::ReportExported,
            $report,
            $report->product_name,
            [
                'type' => 'conformance_report',
                'format' => $format,
                'report_id' => $report->id,
            ],
        );
    }
}
