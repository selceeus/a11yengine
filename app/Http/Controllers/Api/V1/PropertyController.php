<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\ScanStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\V1\PropertyResource;
use App\Models\Agency;
use App\Models\Property;
use App\Models\Scan;
use App\Models\ScanMetric;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class PropertyController extends Controller
{
    public function index(Agency $agency): AnonymousResourceCollection
    {
        $latestScanId = Scan::withoutGlobalScopes()
            ->select('id')
            ->where('agency_id', $agency->id)
            ->whereColumn('property_id', 'properties.id')
            ->where('status', ScanStatus::Completed)
            ->latest('completed_at')
            ->limit(1);

        $properties = Property::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->with('organization:id,name')
            ->addSelect(['latest_completed_scan_id' => $latestScanId])
            ->orderBy('id')
            ->cursorPaginate(25);

        $scanIds = $properties->getCollection()
            ->pluck('latest_completed_scan_id')
            ->filter()
            ->unique()
            ->values();

        $scores = ScanMetric::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->whereIn('scan_id', $scanIds)
            ->where('metric_name', 'experience_score')
            ->whereNull('page_id')
            ->get(['scan_id', 'metric_value'])
            ->keyBy('scan_id');

        $properties->getCollection()->each(function (Property $property) use ($scores): void {
            $property->setAttribute(
                'latest_experience_score',
                $scores->get($property->latest_completed_scan_id)?->metric_value,
            );
        });

        return PropertyResource::collection($properties);
    }
}
