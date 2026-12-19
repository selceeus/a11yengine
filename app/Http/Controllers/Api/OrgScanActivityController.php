<?php

namespace App\Http\Controllers\Api;

use App\Domain\Scans\ScanActivitySummary;
use App\Enums\ScanStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\ScanActivityRequest;
use App\Models\Organization;
use App\Models\Property;
use App\Models\Scan;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;

class OrgScanActivityController extends Controller
{
    public function __invoke(ScanActivityRequest $request, Organization $organization): JsonResponse
    {
        $user = $request->user();

        abort_unless($user->canViewOrg($organization->id), 403);

        $accessiblePropertyIds = $user->accessiblePropertyIds();

        $timezone = $request->validated('timezone', 'UTC');
        $windowStart = CarbonImmutable::now($timezone)->subDays(29)->startOfDay();

        $propertyIds = Property::withoutGlobalScopes()
            ->where('organization_id', $organization->id)
            ->when($accessiblePropertyIds !== null, fn ($query) => $query->whereIn('id', $accessiblePropertyIds))
            ->pluck('id');

        $result = ScanActivitySummary::forQuery(
            Scan::withoutGlobalScopes()
                ->where('agency_id', $organization->agency_id)
                ->whereIn('property_id', $propertyIds)
                ->where('status', ScanStatus::Completed),
            $windowStart,
        );

        return response()->json([
            'days' => $result['days'],
            'all_time' => $result['all_time'],
            'timezone' => $timezone,
            'generated_at' => now()->toISOString(),
        ]);
    }
}
