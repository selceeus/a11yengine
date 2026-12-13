<?php

namespace App\Console\Commands;

use App\Domain\Risk\CalculateRiskTrendMetrics;
use App\Models\Finding;
use App\Models\Issue;
use App\Models\Organization;
use App\Models\Property;
use App\Models\PropertyRiskSnapshot;
use App\Models\RiskSnapshot;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;

class RebuildRiskTrends extends Command
{
    protected $signature = 'risk-trends:rebuild {--apply : Persist occurrence repairs and rebuilt trend metrics}';

    protected $description = 'Dry-run or explicitly rebuild historical risk-trend metrics and occurrence counts';

    public function handle(CalculateRiskTrendMetrics $calculator): int
    {
        $apply = (bool) $this->option('apply');
        $correctedIssues = 0;
        $rebuiltSnapshots = 0;

        Issue::withoutGlobalScopes()
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->chunkById(500, function ($issues) use ($apply, &$correctedIssues): void {
                $issueIds = $issues->modelKeys();
                $scanCounts = Finding::withoutGlobalScopes()
                    ->whereIn('issue_id', $issueIds)
                    ->selectRaw('issue_id, COUNT(DISTINCT scan_id) as scan_count')
                    ->groupBy('issue_id')
                    ->pluck('scan_count', 'issue_id');

                foreach ($issues as $issue) {
                    if (! $scanCounts->has($issue->id)) {
                        continue;
                    }

                    $scanCount = (int) $scanCounts[$issue->id];

                    if ($issue->occurrence_count === $scanCount) {
                        continue;
                    }

                    $correctedIssues++;

                    if ($apply) {
                        Issue::withoutGlobalScopes()
                            ->whereKey($issue->id)
                            ->update(['occurrence_count' => $scanCount]);
                    }
                }
            });

        RiskSnapshot::query()
            ->whereDate('snapshot_date', '<=', now()->toDateString())
            ->orderBy('id')
            ->chunkById(100, function ($snapshots) use ($apply, $calculator, &$rebuiltSnapshots): void {
                foreach ($snapshots as $snapshot) {
                    $organization = Organization::withoutGlobalScopes()->findOrFail($snapshot->organization_id);
                    $metrics = $calculator->handle(
                        $organization,
                        CarbonImmutable::parse($snapshot->snapshot_date)->endOfDay(),
                    );

                    $attributes = $this->snapshotAttributes($metrics);
                    $rebuiltSnapshots++;

                    if ($apply) {
                        $snapshot->fill($attributes);
                        $snapshot->save();
                    }
                }
            });

        PropertyRiskSnapshot::query()
            ->whereDate('snapshot_date', '<=', now()->toDateString())
            ->orderBy('id')
            ->chunkById(100, function ($snapshots) use ($apply, $calculator, &$rebuiltSnapshots): void {
                foreach ($snapshots as $snapshot) {
                    $property = Property::withoutGlobalScopes()->findOrFail($snapshot->property_id);
                    $metrics = $calculator->handle(
                        $property,
                        CarbonImmutable::parse($snapshot->snapshot_date)->endOfDay(),
                    );

                    $attributes = $this->snapshotAttributes($metrics);
                    $rebuiltSnapshots++;

                    if ($apply) {
                        $snapshot->fill($attributes);
                        $snapshot->save();
                    }
                }
            });

        if (! $apply) {
            $this->warn('Dry run: no data was written.');
        }

        $this->info("Occurrence corrections: {$correctedIssues}.");
        $this->info("Historical snapshots to rebuild: {$rebuiltSnapshots}.");

        return self::SUCCESS;
    }

    /**
     * @param  array{
     *     risk_index: int|null,
     *     risk_band: string|null,
     *     risk_index_unavailable_reason: string|null,
     *     raw_weighted_score: int|null,
     *     audited_page_count: int,
     *     audited_property_count: int,
     *     persistence_count: int|null,
     *     severity_breakdown: array{critical: int, high: int, medium: int, low: int}|null,
     *     new_issue_count: int,
     *     resolved_issue_count: int|null,
     *     net_issue_delta_30d: int|null
     * }  $metrics
     * @return array<string, mixed>
     */
    private function snapshotAttributes(array $metrics): array
    {
        return [
            'trend_risk_index' => $metrics['risk_index'],
            'trend_risk_band' => $metrics['risk_band'],
            'trend_index_unavailable_reason' => $metrics['risk_index_unavailable_reason'],
            'trend_raw_score' => $metrics['raw_weighted_score'],
            'audited_page_count' => $metrics['audited_page_count'],
            'audited_property_count' => $metrics['audited_property_count'],
            'trend_persistence_count' => $metrics['persistence_count'],
            'severity_breakdown' => $metrics['severity_breakdown'],
            'trend_new_issue_count' => $metrics['new_issue_count'],
            'trend_resolved_issue_count' => $metrics['resolved_issue_count'],
            'net_issue_delta_30d' => $metrics['net_issue_delta_30d'],
        ];
    }
}
