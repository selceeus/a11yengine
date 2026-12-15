<?php

namespace App\Http\Controllers\Api\V1;

use App\Domain\Audits\GatherAuditContext;
use App\Http\Controllers\Controller;
use App\Http\Resources\V1\AuditResource;
use App\Http\Resources\V1\GovernanceReportResource;
use App\Models\Agency;
use App\Models\Audit;
use App\Models\GovernanceReport;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ReportController extends Controller
{
    public function __construct(private readonly GatherAuditContext $auditContext) {}

    public function audits(Agency $agency): AnonymousResourceCollection
    {
        $audits = Audit::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->with('property:id,slug,name')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->cursorPaginate(25);

        $summaryStatistics = $this->auditContext->summaryStatisticsForAudits($audits->getCollection());
        $audits->getCollection()->each(fn (Audit $audit) => $audit->setAttribute(
            'current_summary_statistics',
            $summaryStatistics[$audit->id] ?? [],
        ));

        return AuditResource::collection($audits);
    }

    public function audit(Agency $agency, string $audit): AuditResource
    {
        $auditModel = Audit::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->with('property:id,slug,name')
            ->findOrFail($audit);

        $summaryStatistics = $this->auditContext->summaryStatisticsForAudits([$auditModel]);
        $auditModel->setAttribute('current_summary_statistics', $summaryStatistics[$auditModel->id] ?? []);

        return new AuditResource($auditModel);
    }

    public function governance(Agency $agency, string $report): GovernanceReportResource
    {
        $reportModel = GovernanceReport::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->with('property:id,slug,name')
            ->findOrFail($report);

        return new GovernanceReportResource($reportModel);
    }
}
