<?php

namespace App\Http\Controllers\Api;

use App\Enums\ActivityLogEvent;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreScheduledScanRequest;
use App\Models\Property;
use App\Models\ScheduledScan;
use App\Services\ActivityLogger;
use App\Services\InteractiveJourneyQueueSafety;
use App\Services\JourneyExecution;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ScheduledScanController extends Controller
{
    use AuthorizesRequests;

    public function __construct(private readonly InteractiveJourneyQueueSafety $queueSafety) {}

    public function index(): JsonResponse
    {
        $this->authorize('viewAny', \App\Models\Scan::class);

        $schedules = ScheduledScan::query()
            ->with('property:id,name,base_url', 'organization:id,name', 'scanJourney:id,name')
            ->latest()
            ->get()
            ->map(fn (ScheduledScan $s) => $this->formatScheduleFull($s));

        return response()->json(['scheduledScans' => $schedules]);
    }

    public function toggle(Property $property, ScheduledScan $scheduledScan, JourneyExecution $journeyExecution): JsonResponse
    {
        $this->authorize('create', [\App\Models\Scan::class, $property]);
        abort_if($scheduledScan->property_id !== $property->id, 403);

        $isActive = DB::transaction(function () use ($property, $scheduledScan, $journeyExecution): bool {
            $this->lockProperty($property);

            $snapshot = $scheduledScan->scan_journey_id === null
                ? null
                : $journeyExecution->lockForProperty($property, $scheduledScan->scan_journey_id);
            $current = ScheduledScan::withoutGlobalScopes()->lockForUpdate()->findOrFail($scheduledScan->id);
            if (
                $current->scan_journey_id !== $scheduledScan->scan_journey_id
                || $current->journey_fingerprint !== $scheduledScan->journey_fingerprint
            ) {
                throw ValidationException::withMessages([
                    'scan_journey_id' => 'The schedule changed. Reload it before continuing.',
                ]);
            }

            if (! $current->is_active && ($current->scan_journey_id !== null || $current->journey_fingerprint !== null)) {
                if ($snapshot === null || $current->journey_fingerprint === null || $current->pause_reason !== null) {
                    throw ValidationException::withMessages([
                        'scan_journey_id' => 'Review and re-acknowledge this schedule before resuming it.',
                    ]);
                }

                $journeyExecution->requireAcknowledgement($snapshot, true);
                if (! hash_equals($current->journey_fingerprint, $snapshot['fingerprint'])) {
                    throw ValidationException::withMessages([
                        'scan_journey_id' => 'The journey has changed. Review and re-acknowledge this schedule.',
                    ]);
                }
                if ($snapshot['has_actions']) {
                    $this->queueSafety->validate();
                }
            }

            if (! $current->is_active) {
                $this->ensureNoOtherActiveSchedule($current);
            }

            $current->update(['is_active' => ! $current->is_active]);

            return $current->is_active;
        });
        ActivityLogger::log(
            $isActive ? ActivityLogEvent::ScheduledScanUpdated : ActivityLogEvent::ScheduledScanPaused,
            $scheduledScan,
            $property->name,
        );

        return response()->json(['scheduledScan' => $this->formatScheduleFull($scheduledScan->fresh())]);
    }

    public function store(StoreScheduledScanRequest $request, Property $property, JourneyExecution $journeyExecution): JsonResponse
    {
        $this->authorize('create', [\App\Models\Scan::class, $property]);

        $data = $request->validated();
        $nextRunAt = $this->computeNextRunAt($data);

        $schedule = DB::transaction(function () use ($request, $property, $journeyExecution, $data, $nextRunAt): ScheduledScan {
            $this->lockProperty($property);

            $journey = $this->journeyAttributes(
                $property,
                $data['scan_journey_id'] ?? null,
                $request->boolean('actions_acknowledged'),
                $data['journey_fingerprint'] ?? null,
                $journeyExecution,
            );

            $current = ScheduledScan::withoutGlobalScopes()
                ->where('agency_id', $property->agency_id)
                ->where('property_id', $property->id)
                ->where('is_active', true)
                ->lockForUpdate()
                ->first();

            if (
                $current !== null
                && ($current->scan_journey_id !== null || $current->journey_fingerprint !== null)
                && ! array_key_exists('scan_journey_id', $data)
            ) {
                throw ValidationException::withMessages([
                    'scan_journey_id' => 'This property already has a journey schedule. Explicitly choose what to scan before replacing it.',
                ]);
            }

            $attributes = [
                'agency_id' => $property->agency_id,
                'organization_id' => $property->organization_id,
                ...$journey,
                'scan_config' => array_key_exists('scan_config', $data) ? $data['scan_config'] : $current?->scan_config,
                'type' => $data['type'],
                'frequency' => $data['frequency'] ?? null,
                'scheduled_at' => isset($data['scheduled_at']) ? Carbon::parse($data['scheduled_at']) : null,
                'run_time' => $data['run_time'] ?? null,
                'timezone' => $data['timezone'] ?? null,
                'run_day_of_week' => $data['run_day_of_week'] ?? null,
                'run_day_of_month' => $data['run_day_of_month'] ?? null,
                'next_run_at' => $nextRunAt,
                'last_run_at' => null,
                'is_active' => true,
            ];

            if ($current !== null) {
                $current->update($attributes);

                return $current;
            }

            return ScheduledScan::create(['property_id' => $property->id, ...$attributes]);
        });

        ActivityLogger::log(
            $schedule->wasRecentlyCreated ? ActivityLogEvent::ScheduledScanCreated : ActivityLogEvent::ScheduledScanUpdated,
            $schedule,
            $property->name,
            ['frequency' => $schedule->frequency],
        );

        return response()->json(['scheduledScan' => $this->formatSchedule($schedule)]);
    }

    public function update(StoreScheduledScanRequest $request, Property $property, ScheduledScan $scheduledScan, JourneyExecution $journeyExecution): JsonResponse
    {
        $this->authorize('create', [\App\Models\Scan::class, $property]);
        abort_if($scheduledScan->property_id !== $property->id, 403);

        $data = $request->validated();
        $nextRunAt = $this->computeNextRunAt($data);

        $scheduledScan = DB::transaction(function () use ($request, $property, $scheduledScan, $journeyExecution, $data, $nextRunAt): ScheduledScan {
            $this->lockProperty($property);

            $journeyId = array_key_exists('scan_journey_id', $data) ? $data['scan_journey_id'] : $scheduledScan->scan_journey_id;
            if ($journeyId === null && $scheduledScan->journey_fingerprint !== null && ! array_key_exists('scan_journey_id', $data)) {
                throw ValidationException::withMessages([
                    'scan_journey_id' => 'The scheduled journey was deleted. Choose a new scan type.',
                ]);
            }

            $journey = $this->journeyAttributes(
                $property,
                $journeyId,
                $request->boolean('actions_acknowledged'),
                $data['journey_fingerprint'] ?? null,
                $journeyExecution,
            );

            $current = ScheduledScan::withoutGlobalScopes()->lockForUpdate()->findOrFail($scheduledScan->id);
            if (! array_key_exists('scan_journey_id', $data) && $current->scan_journey_id !== $scheduledScan->scan_journey_id) {
                throw ValidationException::withMessages([
                    'scan_journey_id' => 'The schedule changed. Reload it before continuing.',
                ]);
            }

            if (! $current->is_active) {
                $this->ensureNoOtherActiveSchedule($current);
            }

            $current->update([
                ...$journey,
                'scan_config' => array_key_exists('scan_config', $data) ? $data['scan_config'] : $current->scan_config,
                'type' => $data['type'],
                'frequency' => $data['frequency'] ?? null,
                'scheduled_at' => isset($data['scheduled_at']) ? Carbon::parse($data['scheduled_at']) : null,
                'run_time' => $data['run_time'] ?? null,
                'timezone' => $data['timezone'] ?? null,
                'run_day_of_week' => $data['run_day_of_week'] ?? null,
                'run_day_of_month' => $data['run_day_of_month'] ?? null,
                'next_run_at' => $nextRunAt,
                'last_run_at' => null,
                'is_active' => true,
            ]);

            return $current;
        });

        ActivityLogger::log(
            ActivityLogEvent::ScheduledScanUpdated,
            $scheduledScan,
            $property->name,
            ['frequency' => $scheduledScan->frequency],
        );

        return response()->json(['scheduledScan' => $this->formatSchedule($scheduledScan->fresh())]);
    }

    public function destroy(Property $property, ScheduledScan $scheduledScan): JsonResponse
    {
        $this->authorize('create', [\App\Models\Scan::class, $property]);
        abort_if($scheduledScan->property_id !== $property->id, 403);

        ActivityLogger::log(
            ActivityLogEvent::ScheduledScanDeleted,
            $scheduledScan,
            $property->name,
            ['frequency' => $scheduledScan->frequency],
        );
        $scheduledScan->delete();

        return response()->json(['success' => true]);
    }

    private function lockProperty(Property $property): void
    {
        Property::withoutGlobalScopes()->whereKey($property->id)->lockForUpdate()->firstOrFail();
    }

    private function ensureNoOtherActiveSchedule(ScheduledScan $schedule): void
    {
        $exists = ScheduledScan::withoutGlobalScopes()
            ->where('property_id', $schedule->property_id)
            ->where('id', '!=', $schedule->id)
            ->where('is_active', true)
            ->exists();

        if ($exists) {
            throw ValidationException::withMessages([
                'schedule' => 'This property already has an active schedule. Pause or remove it before resuming this one.',
            ]);
        }
    }

    /**
     * @return array{scan_journey_id: ?int, journey_fingerprint: ?string, pause_reason: null}
     */
    private function journeyAttributes(
        Property $property,
        ?int $journeyId,
        bool $acknowledged,
        ?string $expectedFingerprint,
        JourneyExecution $journeyExecution,
    ): array {
        if ($journeyId === null) {
            return ['scan_journey_id' => null, 'journey_fingerprint' => null, 'pause_reason' => null];
        }

        $snapshot = $journeyExecution->lockForProperty($property, $journeyId);
        $journeyExecution->requireAcknowledgement($snapshot, $acknowledged);
        if ($expectedFingerprint !== null && ! hash_equals($expectedFingerprint, $snapshot['fingerprint'])) {
            throw ValidationException::withMessages([
                'scan_journey_id' => 'The journey has changed. Review and acknowledge it again.',
            ]);
        }
        if ($snapshot['has_actions']) {
            $this->queueSafety->validate();
        }

        return [
            'scan_journey_id' => $journeyId,
            'journey_fingerprint' => $snapshot['fingerprint'],
            'pause_reason' => null,
        ];
    }

    private function computeNextRunAt(array $data): Carbon
    {
        if ($data['type'] === 'once') {
            return Carbon::parse($data['scheduled_at']);
        }

        // Use the user's browser timezone so "run at 09:00" means 09:00 local, not 09:00 UTC
        $tz = $data['timezone'] ?? 'UTC';
        $now = Carbon::now($tz);
        [$h, $min] = array_map('intval', explode(':', $data['run_time'] ?? '09:00'));
        $dow = isset($data['run_day_of_week']) ? (int) $data['run_day_of_week'] : 1;
        $dom = isset($data['run_day_of_month']) ? (int) $data['run_day_of_month'] : 1;

        return match ($data['frequency']) {
            'daily' => $this->resolveDaily($now, $h, $min),
            'weekly' => $this->resolveWeekly($now, $h, $min, $dow),
            'monthly' => $this->resolveMonthly($now, $h, $min, $dom),
            'quarterly' => $this->resolveQuarterly($now, $h, $min, $dom),
            default => $this->resolveDaily($now, $h, $min),
        };
    }

    private function resolveDaily(Carbon $now, int $h, int $min): Carbon
    {
        $candidate = $now->copy()->setTime($h, $min, 0);

        return ($candidate->isFuture() ? $candidate : $candidate->addDay())->utc();
    }

    private function resolveWeekly(Carbon $now, int $h, int $min, int $dow): Carbon
    {
        if ($now->dayOfWeek === $dow) {
            $today = $now->copy()->setTime($h, $min, 0);
            if ($today->isFuture()) {
                return $today->utc();
            }
        }

        return $now->copy()->next($dow)->setTime($h, $min, 0)->utc();
    }

    private function resolveMonthly(Carbon $now, int $h, int $min, int $dom): Carbon
    {
        $candidate = $now->copy()->setDay(min($dom, $now->daysInMonth))->setTime($h, $min, 0);
        if ($candidate->isFuture()) {
            return $candidate->utc();
        }

        $next = $now->copy()->addMonthNoOverflow()->startOfMonth();

        return $next->setDay(min($dom, $next->daysInMonth))->setTime($h, $min, 0)->utc();
    }

    private function resolveQuarterly(Carbon $now, int $h, int $min, int $dom): Carbon
    {
        $quarterMonths = [1, 4, 7, 10];
        $year = $now->year;

        foreach ([0, 1] as $pass) {
            foreach ($quarterMonths as $qm) {
                if ($pass === 0 && $qm < $now->month) {
                    continue;
                }

                $candidate = Carbon::create($year, $qm, 1, 0, 0, 0, $now->timezone);
                $candidate->setDay(min($dom, $candidate->daysInMonth))->setTime($h, $min, 0);

                if ($candidate->isFuture()) {
                    return $candidate->utc();
                }
            }

            $year++;
        }

        return Carbon::now($now->timezone)->addMonths(3)->setTime($h, $min, 0)->utc();
    }

    private function formatSchedule(ScheduledScan $schedule): array
    {
        return [
            'id' => $schedule->id,
            'type' => $schedule->type,
            'frequency' => $schedule->frequency,
            'scheduled_at' => $schedule->scheduled_at?->toIso8601String(),
            'next_run_at' => $schedule->next_run_at->toIso8601String(),
            'run_time' => $schedule->run_time,
            'timezone' => $schedule->timezone,
            'run_day_of_week' => $schedule->run_day_of_week,
            'run_day_of_month' => $schedule->run_day_of_month,
            'scan_journey_id' => $schedule->scan_journey_id,
            'scan_config' => $schedule->scan_config,
            'journey_missing' => $schedule->scan_journey_id === null && $schedule->journey_fingerprint !== null,
            'pause_reason' => $schedule->pause_reason,
            'is_active' => $schedule->is_active,
            'last_run_at' => $schedule->last_run_at?->toIso8601String(),
            'journey' => $schedule->scanJourney ? [
                'id' => $schedule->scanJourney->id,
                'name' => $schedule->scanJourney->name,
            ] : null,
        ];
    }

    private function formatScheduleFull(ScheduledScan $schedule): array
    {
        return [
            ...$this->formatSchedule($schedule),
            'property' => $schedule->property ? [
                'id' => $schedule->property->id,
                'name' => $schedule->property->name,
                'base_url' => $schedule->property->base_url,
            ] : null,
            'organization' => $schedule->organization ? [
                'id' => $schedule->organization->id,
                'name' => $schedule->organization->name,
            ] : null,
        ];
    }
}
