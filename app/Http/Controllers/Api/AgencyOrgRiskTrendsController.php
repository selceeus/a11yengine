<?php

namespace App\Http\Controllers\Api;

use App\Domain\Risk\RiskTrendSpine;
use App\Http\Controllers\Controller;
use App\Models\Agency;
use App\Models\Organization;
use App\Models\RiskSnapshot;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AgencyOrgRiskTrendsController extends Controller
{
    public function __invoke(Request $request, Agency $agency): JsonResponse
    {
        $user = $request->user();

        abort_unless($user->isSuperUser() || $user->agency_id === $agency->id, 403);

        $days = (int) $request->query('days', 30);

        RiskTrendSpine::validateDays($days);

        $windowStart = CarbonImmutable::now()->subDays($days - 1)->startOfDay();

        // Resolve visible organization IDs scoped to this agency
        $orgIds = Organization::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->pluck('name', 'id');

        if ($orgIds->isEmpty()) {
            return response()->json([
                'organizations' => [],
                'days' => [],
                'generated_at' => now()->toISOString(),
                'trend_definition' => RiskTrendSpine::definition(),
            ]);
        }

        $result = RiskTrendSpine::resolveSnapshots(
            RiskSnapshot::query()->whereIn('organization_id', $orgIds->keys()),
            $windowStart,
            $days,
            [
                'organization_id',
                'snapshot_date',
                'total_risk_score',
                'open_issue_count',
                'trend_risk_index',
                'trend_risk_band',
                'trend_index_unavailable_reason',
                'trend_raw_score',
                'audited_page_count',
                'audited_property_count',
                'trend_persistence_count',
                'severity_breakdown',
                'trend_new_issue_count',
                'trend_resolved_issue_count',
                'net_issue_delta_30d',
            ],
        );
        $snapshots = $result['snapshots'];
        $dateSpine = $result['days'];

        // Index snapshots by [org_id][date]
        $indexed = [];
        foreach ($snapshots as $snap) {
            $indexed[$snap->organization_id][$snap->snapshot_date->toDateString()] = [
                'risk_score' => $snap->total_risk_score,
                'open_issues' => $snap->open_issue_count,
                'trend' => RiskTrendSpine::snapshotTrend($snap),
            ];
        }

        // Build per-org series with zero-filled gaps
        $organizations = [];
        foreach ($orgIds as $id => $name) {
            $series = RiskTrendSpine::buildSeries($indexed[$id] ?? [], $dateSpine, $result['all_time']);
            $organizations[] = [
                'id' => $id,
                'name' => $name,
                'series' => $series,
                'risk_index_change_30d' => RiskTrendSpine::resolveIndexChange30Days(
                    RiskSnapshot::query()->where('organization_id', $id),
                ),
            ];
        }

        return response()->json([
            'organizations' => $organizations,
            'days' => $dateSpine,
            'all_time' => $result['all_time'],
            'generated_at' => now()->toISOString(),
            'trend_definition' => RiskTrendSpine::definition(),
        ]);
    }
}
