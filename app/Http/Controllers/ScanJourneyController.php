<?php

namespace App\Http\Controllers;

use App\Enums\ActivityLogEvent;
use App\Enums\ScanJourneyAction;
use App\Enums\UserRole;
use App\Http\Requests\StoreScanJourneyRequest;
use App\Http\Requests\UpdateScanJourneyRequest;
use App\Models\Agency;
use App\Models\Property;
use App\Models\ScanJourney;
use App\Models\ScanJourneyStep;
use App\Models\ScheduledScan;
use App\Services\ActivityLogger;
use App\Services\JourneyExecution;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ScanJourneyController extends Controller
{
    use AuthorizesRequests;

    public function __construct(private readonly Agency $agency) {}

    public function index(): Response
    {
        $this->authorize('viewAny', ScanJourney::class);

        $journeys = ScanJourney::query()
            ->with('property:id,name')
            ->withCount('steps')
            ->latest()
            ->get();

        return Inertia::render('journeys/index', [
            'journeys' => $journeys,
        ]);
    }

    public function create(): Response
    {
        $this->authorize('create', ScanJourney::class);

        return Inertia::render('journeys/create', [
            'properties' => $this->propertiesForForm(),
        ]);
    }

    public function store(StoreScanJourneyRequest $request): RedirectResponse
    {
        $validated = $request->validated();

        $journey = DB::transaction(function () use ($request, $validated): ScanJourney {
            $hasActions = $this->hasActions($validated['steps']);
            if ($hasActions) {
                abort_unless($request->user()->canManageProperty((int) $validated['property_id']), 403);
            }

            $journey = ScanJourney::create([
                'agency_id' => $this->agency->id,
                'organization_id' => $this->agency->properties()->findOrFail($validated['property_id'])->organization_id,
                'property_id' => $validated['property_id'],
                'name' => $validated['name'],
                'description' => $validated['description'] ?? null,
                'actions_acknowledged_at' => $hasActions ? now() : null,
            ]);

            foreach ($validated['steps'] as $index => $step) {
                $journey->steps()->create($this->stepAttributes($step, $index));
            }

            return $journey;
        });

        ActivityLogger::log(ActivityLogEvent::JourneyCreated, $journey, $journey->name);

        return redirect()->route('journeys.index');
    }

    public function edit(ScanJourney $scanJourney, JourneyExecution $journeyExecution): Response
    {
        $this->authorize('update', $scanJourney);

        $scanJourney->load('steps');
        $scanJourney->steps->each(
            fn (ScanJourneyStep $step) => $step->setAttribute('has_value', $step->getRawOriginal('value') !== null),
        );

        return Inertia::render('journeys/edit', [
            'journey' => $scanJourney,
            'journeySummary' => $journeyExecution->summary($scanJourney, $scanJourney->property->base_url),
            'properties' => $this->propertiesForForm(),
        ]);
    }

    /**
     * @return Collection<int, array{id: int, name: string, can_manage_actions: bool}>
     */
    private function propertiesForForm(): Collection
    {
        $roles = request()->user()->roles()->get();
        $managesAgency = $roles->contains(fn ($role): bool => $role->role === UserRole::SuperUser
            || ($role->role === UserRole::AgencyAdmin && $role->agency_id === $this->agency->id));
        $managedOrganizations = $roles->where('role', UserRole::OrgAdmin)->pluck('organization_id');
        $managedProperties = $roles->where('role', UserRole::PropAdmin)->pluck('property_id');

        return $this->agency->properties()
            ->select(['id', 'name', 'organization_id'])
            ->orderBy('name')
            ->get()
            ->map(fn (Property $property): array => [
                'id' => $property->id,
                'name' => $property->name,
                'can_manage_actions' => $managesAgency
                    || $managedOrganizations->contains($property->organization_id)
                    || $managedProperties->contains($property->id),
            ]);
    }

    public function update(UpdateScanJourneyRequest $request, ScanJourney $scanJourney): RedirectResponse
    {
        $this->authorize('update', $scanJourney);

        $validated = $request->validated();

        $scanJourney = DB::transaction(function () use ($request, $validated, $scanJourney): ScanJourney {
            $scanJourney = ScanJourney::query()->lockForUpdate()->findOrFail($scanJourney->id);
            $attributes = [
                'name' => $validated['name'] ?? $scanJourney->name,
                'description' => array_key_exists('description', $validated) ? $validated['description'] : $scanJourney->description,
            ];

            if (isset($validated['steps'])) {
                $existingSteps = $scanJourney->steps()->lockForUpdate()->get()->keyBy('id');
                $hadActions = $existingSteps->contains(fn (ScanJourneyStep $step): bool => $step->action !== ScanJourneyAction::Visit);
                $hasActions = $this->hasActions($validated['steps']);
                if ($hadActions || $hasActions) {
                    abort_unless($request->user()->canManageProperty($scanJourney->property_id), 403);
                }

                if ($hadActions && collect($validated['steps'])->contains(fn (array $step): bool => ! array_key_exists('action', $step))) {
                    throw ValidationException::withMessages([
                        'steps' => 'Reload this journey in the current editor before changing its actions.',
                    ]);
                }

                $attributes['actions_acknowledged_at'] = $hasActions ? now() : null;
                $retainedIds = [];
                $hasAuditedStep = false;

                foreach ($validated['steps'] as $index => $step) {
                    if (isset($step['id'])) {
                        $journeyStep = $existingSteps->get($step['id']);
                        if ($journeyStep === null) {
                            throw ValidationException::withMessages([
                                'steps' => 'Some journey steps no longer exist. Reload this page and try again.',
                            ]);
                        }

                        $stepAttributes = $this->stepAttributes($step, $index, $journeyStep);
                        $journeyStep->update($stepAttributes);
                    } else {
                        $stepAttributes = $this->stepAttributes($step, $index);
                        $journeyStep = $scanJourney->steps()->create($stepAttributes);
                    }

                    $hasAuditedStep = $hasAuditedStep || (bool) $stepAttributes['audit_after'];
                    $retainedIds[] = $journeyStep->id;
                }

                if ($hasActions && ! $hasAuditedStep) {
                    throw ValidationException::withMessages([
                        'steps' => 'At least one journey step must be audited.',
                    ]);
                }

                $scanJourney->steps()->whereNotIn('id', $retainedIds)->delete();
            }

            $scanJourney->update($attributes);
            if (isset($validated['steps']) || $scanJourney->wasChanged(['name', 'description'])) {
                $this->pauseSchedules($scanJourney, 'Journey changed. Review and re-acknowledge this schedule before resuming.');
            }

            return $scanJourney;
        });

        ActivityLogger::log(ActivityLogEvent::JourneyUpdated, $scanJourney, $scanJourney->name);

        return redirect()->route('journeys.index');
    }

    /**
     * @param  array<int, array<string, mixed>>  $steps
     */
    private function hasActions(array $steps): bool
    {
        return collect($steps)->contains(
            fn (array $step): bool => ($step['action'] ?? ScanJourneyAction::Visit->value) !== ScanJourneyAction::Visit->value,
        );
    }

    /**
     * @param  array<string, mixed>  $step
     * @return array<string, mixed>
     */
    private function stepAttributes(array $step, int $index, ?ScanJourneyStep $existing = null): array
    {
        $action = ScanJourneyAction::from($step['action'] ?? ScanJourneyAction::Visit->value);
        $sameAction = $existing?->action === $action;
        $needsValue = in_array($action, [
            ScanJourneyAction::Fill,
            ScanJourneyAction::Select,
            ScanJourneyAction::Check,
            ScanJourneyAction::Press,
        ], true);
        $value = $step['value'] ?? null;

        if ($needsValue && $value === null && $sameAction && ! ($step['clear_value'] ?? false)) {
            $value = $existing->value;
        }
        if ($action === ScanJourneyAction::Fill && (($step['clear_value'] ?? false) || $value === null)) {
            $value = '';
        }
        if ($action === ScanJourneyAction::Check && $value === null) {
            $value = 'true';
        }
        if (in_array($action, [ScanJourneyAction::Select, ScanJourneyAction::Press], true) && blank($value)) {
            throw ValidationException::withMessages(["steps.{$index}.value" => 'This action requires a value.']);
        }

        return [
            'position' => $index,
            'label' => $step['label'],
            'action' => $action,
            'url' => $action === ScanJourneyAction::Visit ? $step['url'] : null,
            'selector' => $action === ScanJourneyAction::Visit ? null : $step['selector'],
            'value' => $needsValue ? $value : null,
            'is_sensitive' => $needsValue
                ? ($step['is_sensitive'] ?? ($sameAction ? $existing->is_sensitive : $action === ScanJourneyAction::Fill))
                : false,
            'audit_after' => $step['audit_after'] ?? ($sameAction ? $existing->audit_after : true),
            'timeout_ms' => $step['timeout_ms'] ?? ($sameAction ? $existing->timeout_ms : 10000),
        ];
    }

    public function destroy(ScanJourney $scanJourney): RedirectResponse
    {
        $this->authorize('delete', $scanJourney);

        DB::transaction(function () use ($scanJourney): void {
            $scanJourney = ScanJourney::query()->lockForUpdate()->findOrFail($scanJourney->id);
            $this->pauseSchedules($scanJourney, 'The scheduled journey was deleted. Choose a new scan type.');
            ActivityLogger::log(ActivityLogEvent::JourneyDeleted, $scanJourney, $scanJourney->name);
            $scanJourney->delete();
        });

        return redirect()->route('journeys.index');
    }

    private function pauseSchedules(ScanJourney $journey, string $reason): void
    {
        $schedules = ScheduledScan::withoutGlobalScopes()
            ->where('agency_id', $journey->agency_id)
            ->where('scan_journey_id', $journey->id)
            ->lockForUpdate()
            ->get();

        foreach ($schedules as $schedule) {
            $wasActive = $schedule->is_active;
            $schedule->update(['is_active' => false, 'pause_reason' => $reason]);
            if ($wasActive) {
                ActivityLogger::log(ActivityLogEvent::ScheduledScanPaused, $schedule, $journey->name, ['reason' => 'journey_changed']);
            }
        }
    }
}
