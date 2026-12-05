<?php

namespace App\Console\Commands;

use App\Domain\Scans\QueueScan;
use App\Enums\ActivityLogEvent;
use App\Models\ScheduledScan;
use App\Services\ActivityLogger;
use App\Services\JourneyExecution;
use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class RunScheduledScansCommand extends Command
{
    protected $signature = 'scans:run-scheduled';

    protected $description = 'Fire any scheduled scans whose next_run_at has passed';

    public function handle(QueueScan $queueScan, JourneyExecution $journeyExecution): int
    {
        $now = Carbon::now();

        $due = ScheduledScan::query()
            ->with('property')
            ->where('is_active', true)
            ->where('next_run_at', '<=', $now)
            ->get();

        if ($due->isEmpty()) {
            $this->info('No scheduled scans due.');

            return self::SUCCESS;
        }

        $dispatched = 0;
        foreach ($due as $candidate) {
            $result = DB::transaction(function () use ($candidate, $now, $queueScan, $journeyExecution): array {
                $snapshot = null;
                if ($candidate->scan_journey_id !== null && $candidate->property !== null) {
                    try {
                        $snapshot = $journeyExecution->lockForProperty($candidate->property->fresh(), $candidate->scan_journey_id);
                    } catch (ModelNotFoundException) {
                        // A deleted journey must not turn a scheduled journey into a full-site scan.
                    }
                }

                $schedule = ScheduledScan::withoutGlobalScopes()->lockForUpdate()->find($candidate->id);
                if (
                    $schedule === null
                    || ! $schedule->is_active
                    || $schedule->next_run_at->greaterThan($now)
                    || $schedule->scan_journey_id !== $candidate->scan_journey_id
                ) {
                    return ['status' => 'skipped'];
                }

                $invalidJourney = $schedule->pause_reason !== null
                    || ($schedule->journey_fingerprint !== null && $schedule->scan_journey_id === null);
                if ($schedule->scan_journey_id !== null) {
                    $invalidJourney = $invalidJourney || $snapshot === null
                        || $schedule->journey_fingerprint === null
                        || ! hash_equals($schedule->journey_fingerprint, $snapshot['fingerprint']);
                }

                if ($invalidJourney) {
                    $this->pauseForReview($schedule);

                    return ['status' => 'paused'];
                }

                try {
                    $scan = $queueScan->handle(
                        $schedule->property->fresh(),
                        journeyId: $schedule->scan_journey_id,
                        systemMetadata: ['source' => 'scheduled_scan'],
                        actionsAcknowledged: $schedule->journey_fingerprint !== null,
                        expectedJourneyFingerprint: $schedule->journey_fingerprint,
                    );
                } catch (ValidationException) {
                    $this->pauseForReview($schedule);

                    return ['status' => 'paused'];
                }

                $schedule->update($schedule->type === 'once'
                    ? ['is_active' => false, 'last_run_at' => $now]
                    : ['last_run_at' => $now, 'next_run_at' => $schedule->computeNextRunAt($now)]);

                return ['status' => 'dispatched', 'scan_id' => $scan->id, 'property_id' => $schedule->property_id];
            }, attempts: 3);

            if ($result['status'] === 'paused') {
                $this->warn("  paused schedule #{$candidate->id}; review and re-acknowledge its journey.");
            } elseif ($result['status'] === 'dispatched') {
                $dispatched++;
                $this->line("  dispatched scan #{$result['scan_id']} for property {$result['property_id']}");
            }
        }

        $this->info("Done. Dispatched {$dispatched} scan(s).");

        return self::SUCCESS;
    }

    private function pauseForReview(ScheduledScan $schedule): void
    {
        $schedule->update([
            'is_active' => false,
            'pause_reason' => 'The journey changed or is unavailable. Review and re-acknowledge this schedule before resuming.',
        ]);
        ActivityLogger::system(
            $schedule->agency_id,
            ActivityLogEvent::ScheduledScanPaused,
            $schedule,
            $schedule->property?->name,
            ['reason' => 'journey_changed'],
        );
    }
}
