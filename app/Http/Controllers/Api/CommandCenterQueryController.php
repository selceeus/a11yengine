<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\CommandCenterQueryRequest;
use App\Services\CommandCenterQueryService;
use Illuminate\Http\JsonResponse;

class CommandCenterQueryController extends Controller
{
    public function __invoke(CommandCenterQueryRequest $request, CommandCenterQueryService $queries): JsonResponse
    {
        $propertyId = $request->validated('property_id');

        return response()->json($queries->query(
            $request->user(),
            $request->validated('kind'),
            $propertyId === null ? null : (int) $propertyId,
            $request->validated('search'),
        ));
    }
}
