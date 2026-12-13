<?php

namespace App\Http\Controllers\Api;

use App\Domain\Risk\RiskTrendSpine;
use App\Http\Controllers\Controller;
use App\Models\Property;
use App\Models\PropertyRiskSnapshot;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PropertyRiskTrendsController extends Controller
{
    use AuthorizesRequests;

    public function __invoke(Request $request, Property $property): JsonResponse
    {
        $this->authorize('view', $property);

        $days = (int) $request->query('days', 30);

        RiskTrendSpine::validateDays($days);

        $windowStart = CarbonImmutable::now()->subDays($days - 1)->startOfDay();

        $snapshotQuery = PropertyRiskSnapshot::query()->where('property_id', $property->id);
        $indexChange = RiskTrendSpine::resolveIndexChange30Days(clone $snapshotQuery);

        $result = RiskTrendSpine::resolveSnapshots(
            $snapshotQuery,
            $windowStart,
            $days,
            [
                'snapshot_date',
                'risk_score',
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
                'risk_score' => $snap->risk_score,
                'open_issues' => $snap->open_issue_count,
                'trend' => RiskTrendSpine::snapshotTrend($snap),
            ];
        }

        $series = RiskTrendSpine::buildSeries($indexed, $dateSpine);

        return response()->json([
            'series' => $series,
            'days' => $dateSpine,
            'all_time' => $result['all_time'],
            'has_data' => $snapshots->isNotEmpty(),
            'risk_index_change_30d' => $indexChange,
            'generated_at' => now()->toISOString(),
            'trend_definition' => RiskTrendSpine::definition(),
        ]);
    }
}
