<?php

namespace App\Domain\Risk;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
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
            ->get($columns);

        $allTime = false;
        if ($snapshots->isEmpty()) {
            $snapshots = $query->orderBy('snapshot_date')->get($columns);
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
     * @param  array<string, array{risk_score: int, open_issues: int}>  $indexed
     * @param  list<string>  $dateSpine
     * @return list<array{date: string, risk_score: int|null, open_issues: int|null}>
     */
    public static function buildSeries(array $indexed, array $dateSpine, bool $missingAsNull = false): array
    {
        $series = [];

        foreach ($dateSpine as $date) {
            $series[] = [
                'date' => $date,
                'risk_score' => $indexed[$date]['risk_score'] ?? ($missingAsNull ? null : 0),
                'open_issues' => $indexed[$date]['open_issues'] ?? ($missingAsNull ? null : 0),
            ];
        }

        return $series;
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
