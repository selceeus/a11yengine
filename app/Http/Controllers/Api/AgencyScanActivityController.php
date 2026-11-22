<?php

namespace App\Http\Controllers\Api;

use App\Domain\Scans\ScanActivitySummary;
use App\Enums\ScanStatus;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\Agency;
use App\Models\Scan;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AgencyScanActivityController extends Controller
{
    public function __invoke(Request $request, Agency $agency): JsonResponse
    {
        $user = $request->user();

        abort_unless($user->isSuperUser() || $user->agency_id === $agency->id, 403);

        $windowStart = CarbonImmutable::now()->subDays(29)->startOfDay();

        $query = Scan::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('status', ScanStatus::Completed);

        if (! $user->isSuperUser() && $user->hasRole(UserRole::PropAdmin)) {
            $propertyIds = $user->roles()
                ->where('role', UserRole::PropAdmin->value)
                ->whereNotNull('property_id')
                ->pluck('property_id');

            $query->whereIn('property_id', $propertyIds);
        }

        $result = ScanActivitySummary::forQuery($query, $windowStart);

        return response()->json([
            'days' => $result['days'],
            'all_time' => $result['all_time'],
            'generated_at' => now()->toISOString(),
        ]);
    }
}
