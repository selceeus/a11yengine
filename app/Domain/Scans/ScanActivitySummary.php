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
        $timezone = $windowStart->timezoneName;
        $end = CarbonImmutable::now($timezone)->startOfDay()->addDay()->utc();
        $query->whereNotNull('completed_at')->where('completed_at', '<', $end);

        $aggregate = function (Builder $builder) use ($timezone): array {
            $byDate = [];

            foreach ($builder->select(['completed_at', 'total_violations'])->orderBy('completed_at')->cursor() as $scan) {
                $date = CarbonImmutable::parse($scan->completed_at)->setTimezone($timezone)->toDateString();
                $byDate[$date] ??= ['scans' => 0, 'violations' => 0];
                $byDate[$date]['scans']++;
                $byDate[$date]['violations'] += $scan->total_violations ?? 0;
            }

            return $byDate;
        };

        $byDate = $aggregate((clone $query)->where('completed_at', '>=', $windowStart->utc()));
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
