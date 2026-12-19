<?php

namespace App\Http\Controllers\Api;

use App\Domain\Scans\ScanActivitySummary;
use App\Enums\ScanStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\ScanActivityRequest;
use App\Models\Agency;
use App\Models\Scan;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;

class AgencyScanActivityController extends Controller
{
    public function __invoke(ScanActivityRequest $request, Agency $agency): JsonResponse
    {
        $user = $request->user();

        abort_unless($user->canManageAgency($agency->id), 403);

        $timezone = $request->validated('timezone', 'UTC');
        $windowStart = CarbonImmutable::now($timezone)->subDays(29)->startOfDay();

        $query = Scan::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('status', ScanStatus::Completed);

        $result = ScanActivitySummary::forQuery($query, $windowStart);

        return response()->json([
            'days' => $result['days'],
            'all_time' => $result['all_time'],
            'timezone' => $timezone,
            'generated_at' => now()->toISOString(),
        ]);
    }
}
