<?php

namespace App\Domain\Risk;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Validation\ValidationException;

class RiskTrendSpine
{
    /** @var list<int> */
    public const ALLOWED_DAYS = [7, 30, 90];

    /**
     * Validate the requested days parameter against the allowed window sizes.
     *
     * @throws ValidationException
     */
    public static function validateDays(int $days): void
    {
        if (! in_array($days, self::ALLOWED_DAYS, strict: true)) {
            throw ValidationException::withMessages(['days' => 'days must be 7, 30, or 90.']);
        }
    }

    /**
     * @param  Builder<\Illuminate\Database\Eloquent\Model>  $query
     * @param  list<string>  $columns
     * @return array{snapshots: \Illuminate\Database\Eloquent\Collection, days: list<string>, all_time: bool}
     */
    public static function resolveSnapshots(Builder $query, CarbonImmutable $windowStart, int $days, array $columns): array
    {
        $query->where('snapshot_date', '<=', CarbonImmutable::now()->toDateString());
        $snapshots = (clone $query)
            ->where('snapshot_date', '>=', $windowStart->toDateString())
            ->orderBy('snapshot_date')
            ->orderBy('created_at')
            ->orderBy('id')
            ->get($columns);

        $allTime = false;
        if ($snapshots->isEmpty()) {
            $snapshots = $query
                ->orderBy('snapshot_date')
                ->orderBy('created_at')
                ->orderBy('id')
                ->get($columns);
            $allTime = $snapshots->isNotEmpty();
        }

        $dateSpine = $allTime
            ? $snapshots->map(fn ($snapshot) => $snapshot->snapshot_date->toDateString())->unique()->values()->all()
            : self::buildDateSpine($windowStart, $days);

        return ['snapshots' => $snapshots, 'days' => $dateSpine, 'all_time' => $allTime];
    }

    /**
     * Build a sequential list of date strings for the given window.
     *
     * @return list<string>
     */
    public static function buildDateSpine(CarbonImmutable $windowStart, int $days): array
    {
        $dateSpine = [];

        for ($i = 0; $i < $days; $i++) {
            $dateSpine[] = $windowStart->addDays($i)->toDateString();
        }

        return $dateSpine;
    }

    /**
     * Build a zero-filled series from a date-indexed snapshot map.
     *
     * @param  array<string, array{risk_score: int, open_issues: int, trend: array<string, mixed>}>  $indexed
     * @param  list<string>  $dateSpine
     * @return list<array{date: string, risk_score: int|null, open_issues: int|null, trend: array<string, mixed>}>
     */
    public static function buildSeries(array $indexed, array $dateSpine, bool $missingAsNull = false): array
    {
        $series = [];

        foreach ($dateSpine as $date) {
            $series[] = [
                'date' => $date,
                'risk_score' => $indexed[$date]['risk_score'] ?? ($missingAsNull ? null : 0),
                'open_issues' => $indexed[$date]['open_issues'] ?? ($missingAsNull ? null : 0),
                'trend' => $indexed[$date]['trend'] ?? self::emptyTrend(),
            ];
        }

        return $series;
    }

    /**
     * @return array<string, mixed>
     */
    public static function snapshotTrend(Model $snapshot): array
    {
        return [
            'risk_index' => $snapshot->trend_risk_index,
            'risk_band' => $snapshot->trend_risk_band,
            'risk_index_unavailable_reason' => $snapshot->trend_index_unavailable_reason,
            'raw_score' => $snapshot->trend_raw_score,
            'audited_page_count' => $snapshot->audited_page_count,
            'audited_property_count' => $snapshot->audited_property_count,
            'persistence_count' => $snapshot->trend_persistence_count,
            'severity_breakdown' => $snapshot->severity_breakdown,
            'new_issues' => $snapshot->trend_new_issue_count,
            'resolved_issues' => $snapshot->trend_resolved_issue_count,
            'net_issue_delta_30d' => $snapshot->net_issue_delta_30d,
            'snapshot_recorded' => true,
            'metrics_available' => $snapshot->trend_risk_index !== null
                || $snapshot->trend_index_unavailable_reason !== null,
        ];
    }

    /**
     * @param  Builder<\Illuminate\Database\Eloquent\Model>  $query
     * @return array{
     *     current_index: int,
     *     previous_index: int,
     *     change_points: int,
     *     change_percent: float|null,
     *     current_date: string,
     *     comparison_date: string,
     *     comparison_days: int
     * }|null
     */
    public static function resolveIndexChange30Days(Builder $query): ?array
    {
        $current = (clone $query)
            ->whereNotNull('trend_risk_index')
            ->whereDate('snapshot_date', '<=', CarbonImmutable::today()->toDateString())
            ->orderByDesc('snapshot_date')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->first(['snapshot_date', 'trend_risk_index']);

        if ($current === null) {
            return null;
        }

        $currentDate = CarbonImmutable::parse($current->snapshot_date);
        $comparison = (clone $query)
            ->whereNotNull('trend_risk_index')
            ->whereDate('snapshot_date', '<=', $currentDate->subDays(30)->toDateString())
            ->orderByDesc('snapshot_date')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->first(['snapshot_date', 'trend_risk_index']);

        if ($comparison === null) {
            return null;
        }

        $currentIndex = (int) $current->trend_risk_index;
        $previousIndex = (int) $comparison->trend_risk_index;
        $changePoints = $currentIndex - $previousIndex;

        return [
            'current_index' => $currentIndex,
            'previous_index' => $previousIndex,
            'change_points' => $changePoints,
            'change_percent' => $previousIndex === 0
                ? null
                : round(($changePoints / $previousIndex) * 100, 1),
            'current_date' => $currentDate->toDateString(),
            'comparison_date' => CarbonImmutable::parse($comparison->snapshot_date)->toDateString(),
            'comparison_days' => self::calendarDaysBetween(
                CarbonImmutable::parse($comparison->snapshot_date),
                $currentDate,
            ),
        ];
    }

    private static function calendarDaysBetween(CarbonImmutable $from, CarbonImmutable $to): int
    {
        return (int) CarbonImmutable::parse($from->toDateString(), 'UTC')
            ->diffInDays(CarbonImmutable::parse($to->toDateString(), 'UTC'), false);
    }

    /**
     * @return array<string, mixed>
     */
    public static function definition(): array
    {
        return CalculateRiskTrendMetrics::definition();
    }

    /**
     * @return array<string, mixed>
     */
    private static function emptyTrend(): array
    {
        return [
            'risk_index' => null,
            'risk_band' => null,
            'risk_index_unavailable_reason' => null,
            'raw_score' => null,
            'audited_page_count' => null,
            'audited_property_count' => null,
            'persistence_count' => null,
            'severity_breakdown' => null,
            'new_issues' => null,
            'resolved_issues' => null,
            'net_issue_delta_30d' => null,
            'snapshot_recorded' => false,
            'metrics_available' => false,
        ];
    }

    /**
     * SQL CASE expression that converts severity string to a numeric rank (4=critical … 1=low).
     * Use inside selectRaw() to determine the "highest" severity for a group.
     */
    public static function severityCaseSql(string $column = 'severity'): string
    {
        return "MAX(CASE {$column}
                    WHEN 'critical' THEN 4
                    WHEN 'high'     THEN 3
                    WHEN 'medium'   THEN 2
                    WHEN 'low'      THEN 1
                    ELSE 0 END) as severity_order";
    }

    /**
     * Map a numeric severity rank back to its string label.
     */
    public static function rankToSeverity(int $rank): ?string
    {
        return match ($rank) {
            4 => 'critical',
            3 => 'high',
            2 => 'medium',
            1 => 'low',
            default => null,
        };
    }
}
