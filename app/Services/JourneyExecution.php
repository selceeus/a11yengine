<?php

namespace App\Services;

use App\Enums\ScanJourneyAction;
use App\Models\Property;
use App\Models\ScanJourney;
use App\Models\ScanJourneyStep;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Validation\ValidationException;

class JourneyExecution
{
    /**
     * @return array<string, mixed>
     */
    public function summary(ScanJourney $journey, string $propertyUrl): array
    {
        $steps = $journey->steps;

        return [
            'id' => $journey->id,
            'name' => $journey->name,
            'steps_count' => $steps->count(),
            'has_actions' => $this->hasActions($steps),
            'actions_approved' => $journey->actions_acknowledged_at !== null,
            'fingerprint' => $this->fingerprint($journey, $steps, $propertyUrl),
            'steps' => $steps->map(fn (ScanJourneyStep $step): array => [
                'label' => $step->label,
                'action' => $step->action->value,
            ])->all(),
        ];
    }

    /**
     * The caller must hold a database transaction while using this snapshot.
     *
     * @return array{journey: ScanJourney, steps: Collection<int, ScanJourneyStep>, has_actions: bool, fingerprint: string}
     */
    public function lockForProperty(Property $property, int $journeyId): array
    {
        $journey = ScanJourney::withoutGlobalScopes()
            ->where('agency_id', $property->agency_id)
            ->where('property_id', $property->id)
            ->lockForUpdate()
            ->findOrFail($journeyId);
        $steps = $journey->steps()->lockForUpdate()->get();

        return [
            'journey' => $journey,
            'steps' => $steps,
            'has_actions' => $this->hasActions($steps),
            'fingerprint' => $this->fingerprint($journey, $steps, $property->base_url),
        ];
    }

    /**
     * @param  Collection<int, ScanJourneyStep>  $steps
     */
    public function hasActions(Collection $steps): bool
    {
        return $steps->contains(fn (ScanJourneyStep $step): bool => $step->action !== ScanJourneyAction::Visit);
    }

    /**
     * @param  Collection<int, ScanJourneyStep>  $steps
     */
    public function fingerprint(ScanJourney $journey, Collection $steps, string $propertyUrl): string
    {
        $data = [
            'journey' => [$journey->id, $journey->name, $journey->description, $journey->actions_acknowledged_at?->toJSON()],
            'property_origin' => $propertyUrl,
            'steps' => $steps->map(fn (ScanJourneyStep $step): array => [
                $step->uuid,
                $step->position,
                $step->label,
                $step->action->value,
                $step->url,
                $step->selector,
                $step->getRawOriginal('value'),
                $step->is_sensitive,
                $step->audit_after,
                $step->timeout_ms,
            ])->all(),
        ];

        return hash('sha256', json_encode($data, JSON_THROW_ON_ERROR));
    }

    /**
     * @param  array{journey: ScanJourney, has_actions: bool}  $snapshot
     */
    public function requireAcknowledgement(array $snapshot, bool $acknowledged): void
    {
        if ($snapshot['has_actions'] && $snapshot['journey']->actions_acknowledged_at === null) {
            throw ValidationException::withMessages([
                'scan_journey_id' => 'An administrator must review and acknowledge this journey before it can run.',
            ]);
        }

        if ($snapshot['has_actions'] && ! $acknowledged) {
            throw ValidationException::withMessages([
                'actions_acknowledged' => 'Acknowledge that journey actions can change the live site.',
            ]);
        }
    }

    /**
     * @param  Collection<int, ScanJourneyStep>  $steps
     * @return array<int, array<string, mixed>>
     */
    public function crawlerSteps(Collection $steps): array
    {
        return $steps->map(fn (ScanJourneyStep $step): array => [
            'key' => $step->uuid,
            'position' => $step->position,
            'label' => $step->label,
            'action' => $step->action->value,
            'url' => $step->url,
            'selector' => $step->selector,
            'value' => $step->value,
            'isSensitive' => $step->is_sensitive,
            'auditAfter' => $step->audit_after,
            'timeoutMs' => $step->timeout_ms,
        ])->all();
    }
}
