<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\ListIssuesRequest;
use App\Http\Resources\V1\IssueResource;
use App\Models\Agency;
use App\Models\Issue;
use App\Models\Property;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class IssueController extends Controller
{
    public function index(ListIssuesRequest $request, Agency $agency): AnonymousResourceCollection
    {
        $issues = Issue::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->with(['property:id,slug,name', 'links.integration:id,provider'])
            ->when($request->has('property'), function ($query) use ($request, $agency): void {
                $property = $request->validated('property');
                $propertyId = filter_var($property, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
                $propertyModel = Property::withoutGlobalScopes()
                    ->where('agency_id', $agency->id)
                    ->where(fn ($query) => $query
                        ->where('slug', $property)
                        ->when($propertyId !== false, fn ($query) => $query->orWhere('id', $propertyId)))
                    ->firstOrFail();
                $query->where('property_id', $propertyModel->id);
            })
            ->when($request->validated('status'), fn ($query, string $status) => $query->where('status', $status))
            ->when($request->validated('severity'), fn ($query, string $severity) => $query->where('severity', $severity))
            ->when($request->validated('wcag'), fn ($query, string $wcag) => $query->where('wcag_criteria', $wcag))
            ->when($request->validated('updated_since'), fn ($query, string $updatedSince) => $query->where('updated_at', '>=', $updatedSince))
            ->orderByDesc('updated_at')
            ->orderByDesc('id')
            ->cursorPaginate($request->integer('per_page', 25));

        return IssueResource::collection($issues);
    }

    public function show(Agency $agency, string $issue): IssueResource
    {
        $issueModel = Issue::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->with(['property:id,slug,name', 'links.integration:id,provider'])
            ->findOrFail($issue);

        return new IssueResource($issueModel);
    }
}
