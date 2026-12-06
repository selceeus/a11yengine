<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\V1\JourneyResource;
use App\Models\Agency;
use App\Models\ScanJourney;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class JourneyController extends Controller
{
    public function index(Agency $agency): AnonymousResourceCollection
    {
        $journeys = ScanJourney::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->with(['property:id,slug,name,base_url', 'steps'])
            ->orderBy('id')
            ->cursorPaginate(25);

        return JourneyResource::collection($journeys);
    }

    public function show(Agency $agency, string $journey): JourneyResource
    {
        $journeyId = filter_var($journey, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        abort_if($journeyId === false, 404);

        $journeyModel = ScanJourney::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->with(['property:id,slug,name,base_url', 'steps'])
            ->findOrFail($journeyId);

        return new JourneyResource($journeyModel);
    }
}
