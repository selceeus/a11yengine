<?php

namespace App\Http\Controllers\Api;

use App\Domain\Audits\CompareAuditTrends;
use App\Enums\ScanStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\AuditTrendRequest;
use App\Models\Property;
use App\Models\Scan;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\JsonResponse;

class AuditTrendController extends Controller
{
    use AuthorizesRequests;

    public function __invoke(AuditTrendRequest $request, Property $property, CompareAuditTrends $trends): JsonResponse
    {
        $this->authorize('view', $property);

        $days = $request->integer('days', 30);
        $allScanHistory = $request->validated('scan_history_range') === 'all';

        $latestAudit = \App\Models\Audit::withoutGlobalScopes()
            ->where('property_id', $property->id)
            ->where('status', \App\Enums\AuditStatus::Completed)
            ->whereNotNull('generated_at')
            ->where('generated_at', '<=', now()->endOfDay())
            ->latest('generated_at')
            ->first();

        $trend = $latestAudit
            ? $trends->handle($latestAudit, $days, includeAllHistoryWhenEmpty: true)
            : [
                'history' => [],
                'audit_count' => 0,
                'previous_score' => null,
                'score_delta' => null,
                'trend_direction' => 'stable',
                'all_time' => false,
            ];

        $now = CarbonImmutable::now();
        $scanQuery = $property->scans()
            ->where('status', ScanStatus::Completed)
            ->whereNotNull('completed_at')
            ->where('completed_at', '<=', $now)
            ->orderBy('completed_at')
            ->orderBy('id');
        $columns = ['id', 'total_violations', 'completed_at'];
        $scans = (clone $scanQuery)
            ->when(! $allScanHistory, fn ($query) => $query->where('completed_at', '>=', $now->subDays($days - 1)->startOfDay()))
            ->get($columns);
        $scanHistoryAllTime = $allScanHistory;

        if (! $allScanHistory && $scans->isEmpty()) {
            $scans = $scanQuery->get($columns);
            $scanHistoryAllTime = $scans->isNotEmpty();
        }

        return response()->json([
            ...$trend,
            'scan_history' => $scans->map(fn (Scan $scan): array => [
                'id' => $scan->id,
                'finding_count' => $scan->total_violations,
                'completed_at' => $scan->completed_at->toIso8601String(),
            ])->all(),
            'scan_history_all_time' => $scanHistoryAllTime,
            'property_id' => $property->id,
            'days' => $days,
            'generated_at' => now()->toISOString(),
        ]);
    }
}
