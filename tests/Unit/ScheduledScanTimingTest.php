<?php

use App\Models\ScheduledScan;
use Illuminate\Support\Carbon;

it('keeps weekly scans on their configured local weekday after a delayed run', function (string $from, ?int $dayOfWeek, string $expected): void {
    $schedule = new ScheduledScan([
        'frequency' => 'weekly',
        'timezone' => 'America/Chicago',
        'run_time' => '09:00',
        'run_day_of_week' => $dayOfWeek,
    ]);

    expect($schedule->computeNextRunAt(Carbon::parse($from, 'UTC'))->toDateTimeString())->toBe($expected);
})->with([
    'late Tuesday run' => ['2026-12-15 18:00:00', 1, '2026-12-21 15:00:00'],
    'before the next Monday occurrence' => ['2026-12-14 14:00:00', 1, '2026-12-14 15:00:00'],
    'after the Monday occurrence' => ['2026-12-14 16:00:00', 1, '2026-12-21 15:00:00'],
    'default weekday' => ['2026-12-15 18:00:00', null, '2026-12-21 15:00:00'],
    'daylight saving transition' => ['2026-03-03 15:00:00', 1, '2026-03-09 14:00:00'],
]);
