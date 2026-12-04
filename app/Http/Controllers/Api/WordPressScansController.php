<?php

namespace App\Http\Controllers\Api;

use App\Domain\Scans\QueueScan;
use App\Http\Controllers\Controller;
use App\Models\Agency;
use App\Models\ApiKey;
use App\Models\Property;
use Illuminate\Http\JsonResponse;

class WordPressScansController extends Controller
{
    public function __invoke(string $propertySlug, QueueScan $queueScan): JsonResponse
    {
        $agency = app(Agency::class);
        $apiKey = app(ApiKey::class);

        $property = Property::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('slug', $propertySlug)
            ->firstOrFail();

        $scan = $queueScan->handle(property: $property, apiKey: $apiKey);

        return response()->json([
            'scan_id' => $scan->id,
            'property' => [
                'id' => $property->id,
                'name' => $property->name,
                'slug' => $property->slug,
            ],
            'status' => $scan->status->value,
            'message' => 'Scan queued successfully.',
            'created_at' => $scan->created_at->toISOString(),
        ], 201);
    }
}
