<?php

namespace App\Http\Controllers\Api;

use App\Domain\Risk\RiskTrendSpine;
use App\Http\Controllers\Controller;
use App\Models\Organization;
use App\Models\RiskSnapshot;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OrgRiskTrendsController extends Controller
{
    public function __invoke(Request $request, Organization $organization): JsonResponse
    {
        $user = $request->user();

        abort_unless($user->isSuperUser() || $user->agency_id === $organization->agency_id, 403);

        $days = (int) $request->query('days', 30);

        RiskTrendSpine::validateDays($days);

        $windowStart = CarbonImmutable::now()->subDays($days - 1)->startOfDay();

        $snapshotQuery = RiskSnapshot::query()->where('organization_id', $organization->id);
        $indexChange = RiskTrendSpine::resolveIndexChange30Days(clone $snapshotQuery);

        $result = RiskTrendSpine::resolveSnapshots(
            $snapshotQuery,
            $windowStart,
            $days,
            [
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

        $indexed = [];
        foreach ($snapshots as $snap) {
            $indexed[$snap->snapshot_date->toDateString()] = [
                'risk_score' => $snap->total_risk_score,
                'open_issues' => $snap->open_issue_count,
                'trend' => RiskTrendSpine::snapshotTrend($snap),
            ];
        }

        $series = RiskTrendSpine::buildSeries($indexed, $dateSpine);

        $orgEntry = [
            'id' => $organization->id,
            'name' => $organization->name,
            'series' => $series,
            'risk_index_change_30d' => $indexChange,
        ];

        return response()->json([
            'organization' => [
                'id' => $organization->id,
                'name' => $organization->name,
            ],
            'series' => $series,
            'organizations' => [$orgEntry],
            'days' => $dateSpine,
            'all_time' => $result['all_time'],
            'risk_index_change_30d' => $indexChange,
            'generated_at' => now()->toISOString(),
            'trend_definition' => RiskTrendSpine::definition(),
        ]);
    }
}
