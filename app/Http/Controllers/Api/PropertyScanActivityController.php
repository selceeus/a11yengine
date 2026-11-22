<?php

namespace App\Http\Controllers\Api;

use App\Domain\Scans\ScanActivitySummary;
use App\Enums\ScanStatus;
use App\Http\Controllers\Controller;
use App\Models\Property;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PropertyScanActivityController extends Controller
{
    use AuthorizesRequests;

    public function __invoke(Request $request, Property $property): JsonResponse
    {
        $this->authorize('view', $property);

        $windowStart = CarbonImmutable::now()->subDays(29)->startOfDay();

        $result = ScanActivitySummary::forQuery(
            $property->scans()->where('status', ScanStatus::Completed)->getQuery(),
            $windowStart,
        );

        return response()->json([
            'days' => $result['days'],
            'all_time' => $result['all_time'],
            'generated_at' => now()->toISOString(),
        ]);
    }
}
