<?php

namespace App\Domain\Scans;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;

class ScanActivitySummary
{
    /**
     * @param  Builder<\App\Models\Scan>  $query
     * @return array{days: list<array{date: string, scans: int, violations: int}>, all_time: bool}
     */
    public static function forQuery(Builder $query, CarbonImmutable $windowStart): array
    {
        $query->whereNotNull('completed_at')->where('completed_at', '<=', CarbonImmutable::now()->endOfDay());

        $aggregate = fn (Builder $builder) => $builder
            ->selectRaw('DATE(completed_at) as day, COUNT(*) as scan_count, SUM(total_violations) as total_violations')
            ->groupByRaw('DATE(completed_at)')
            ->orderByRaw('DATE(completed_at)')
            ->get()
            ->keyBy('day')
            ->map(fn ($row) => [
                'scans' => (int) $row->scan_count,
                'violations' => (int) ($row->total_violations ?? 0),
            ])
            ->toArray();

        $byDate = $aggregate((clone $query)->where('completed_at', '>=', $windowStart));
        $allTime = false;
        if ($byDate === []) {
            $byDate = $aggregate($query);
            $allTime = $byDate !== [];
        }

        $days = $allTime
            ? array_map(fn ($date, $values) => ['date' => $date, ...$values], array_keys($byDate), array_values($byDate))
            : self::buildDaySpine($byDate, $windowStart);

        return ['days' => $days, 'all_time' => $allTime];
    }

    /**
     * Build a 30-day zero-filled date spine from a keyed-by-date scan aggregate.
     *
     * @param  array<string, array{scans: int, violations: int}>  $byDate
     * @return list<array{date: string, scans: int, violations: int}>
     */
    public static function buildDaySpine(array $byDate, CarbonImmutable $windowStart): array
    {
        $days = [];

        for ($i = 0; $i < 30; $i++) {
            $date = $windowStart->addDays($i)->toDateString();
            $days[] = [
                'date' => $date,
                'scans' => $byDate[$date]['scans'] ?? 0,
                'violations' => $byDate[$date]['violations'] ?? 0,
            ];
        }

        return $days;
    }
}
