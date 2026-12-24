<?php

namespace App\Services;

use App\Enums\IssueStatus;
use App\Enums\ScanStatus;
use App\Models\Issue;
use App\Models\Property;
use App\Models\Scan;
use App\Models\User;

class CommandCenterQueryService
{
    /**
     * @return array{kind: string, property_id: ?int, limit: int, has_more: bool, results: array<int, array<string, mixed>>}
     */
    public function query(User $user, string $kind, ?int $propertyId = null, ?string $search = null): array
    {
        $propertyIds = $user->accessiblePropertyIds();
        $agencyId = $user->isSuperUser() ? null : $user->agency_id;
        $results = match ($kind) {
            'properties' => Property::query()
                ->when($agencyId !== null, fn ($query) => $query->where('agency_id', $agencyId))
                ->when(! $user->isSuperUser() && $agencyId === null, fn ($query) => $query->whereRaw('1 = 0'))
                ->when($propertyIds !== null, fn ($query) => $query->whereIn('id', $propertyIds))
                ->when($propertyId !== null, fn ($query) => $query->whereKey($propertyId))
                ->when($search !== null && trim($search) !== '', fn ($query) => $query
                    ->where(fn ($query) => $query
                        ->whereRaw('LOWER(name) LIKE ?', ['%'.mb_strtolower(trim($search)).'%'])
                        ->orWhereRaw('LOWER(base_url) LIKE ?', ['%'.mb_strtolower(trim($search)).'%'])))
                ->orderBy('name')->orderBy('id')
                ->limit(21)->get(['id', 'name', 'base_url'])
                ->map(fn (Property $property): array => [
                    'id' => $property->id,
                    'name' => $property->name,
                    'base_url' => $property->base_url,
                    'url' => route('properties.show', $property),
                ]),
            'active_issues' => Issue::query()
                ->when($agencyId !== null, fn ($query) => $query->where('agency_id', $agencyId))
                ->when(! $user->isSuperUser() && $agencyId === null, fn ($query) => $query->whereRaw('1 = 0'))
                ->when($agencyId !== null, fn ($query) => $query->whereHas('property', fn ($query) => $query->where('agency_id', $agencyId)))
                ->whereNotNull('property_id')
                ->when($propertyIds !== null, fn ($query) => $query->whereIn('property_id', $propertyIds))
                ->when($propertyId !== null, fn ($query) => $query->where('property_id', $propertyId))
                ->whereIn('status', IssueStatus::activeStatusValues())
                ->with('property:id,name')
                ->orderByDesc('last_detected_at')->orderByDesc('id')
                ->limit(21)->get(['id', 'property_id', 'rule_key', 'description', 'severity', 'status', 'last_detected_at'])
                ->map(fn (Issue $issue): array => [
                    'id' => $issue->id,
                    'property' => $issue->property?->name,
                    'rule_key' => $issue->rule_key,
                    'description' => $issue->description,
                    'severity' => $issue->severity->value,
                    'status' => $issue->status->value,
                    'last_detected_at' => $issue->last_detected_at?->toIso8601String(),
                    'url' => route('issues.show', $issue),
                ]),
            'failed_scans' => Scan::query()
                ->when($agencyId !== null, fn ($query) => $query->where('agency_id', $agencyId))
                ->when(! $user->isSuperUser() && $agencyId === null, fn ($query) => $query->whereRaw('1 = 0'))
                ->when($agencyId !== null, fn ($query) => $query->whereHas('property', fn ($query) => $query->where('agency_id', $agencyId)))
                ->whereNotNull('property_id')
                ->when($propertyIds !== null, fn ($query) => $query->whereIn('property_id', $propertyIds))
                ->when($propertyId !== null, fn ($query) => $query->where('property_id', $propertyId))
                ->where('status', ScanStatus::Failed)
                ->with('property:id,name')
                ->orderByDesc('created_at')->orderByDesc('id')
                ->limit(21)->get(['id', 'property_id', 'status', 'created_at', 'completed_at'])
                ->map(fn (Scan $scan): array => [
                    'id' => $scan->id,
                    'property' => $scan->property?->name,
                    'status' => $scan->status->value,
                    'created_at' => $scan->created_at?->toIso8601String(),
                    'completed_at' => $scan->completed_at?->toIso8601String(),
                    'url' => route('scans.show', $scan),
                ]),
        };

        return [
            'kind' => $kind,
            'property_id' => $propertyId,
            'limit' => 20,
            'has_more' => $results->count() > 20,
            'results' => $results->take(20)->values()->all(),
        ];
    }

    public function scopeFingerprint(User $user): string
    {
        $ids = $user->accessiblePropertyIds();
        if ($ids === null && ! $user->isSuperUser()) {
            $ids = Property::withoutGlobalScopes()->where('agency_id', $user->agency_id)->pluck('id')->all();
        }
        if ($ids !== null) {
            sort($ids);
        }

        return hash('sha256', json_encode([
            'agency_id' => $user->agency_id,
            'superuser' => $user->isSuperUser(),
            'property_ids' => $ids,
        ], JSON_THROW_ON_ERROR));
    }
}
