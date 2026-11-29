<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Issue;
use App\Models\IssueCluster;
use App\Models\Property;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PropertyIssueClustersController extends Controller
{
    public function issues(Request $request, Property $property, IssueCluster $issueCluster, int $clusterIndex): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->isSuperUser() || $user->agency_id === $property->agency_id, 403);
        abort_unless($issueCluster->property_id === $property->id, 404);

        $cluster = $issueCluster->clusters[$clusterIndex] ?? null;
        abort_unless(is_array($cluster) && isset($cluster['issue_ids']) && is_array($cluster['issue_ids']), 404);
        abort_unless(collect($cluster['issue_ids'])->every(fn ($id) => is_int($id) && $id > 0), 422, 'Invalid cluster issue IDs.');

        $issues = Issue::query()
            ->where('property_id', $property->id)
            ->whereIn('id', $cluster['issue_ids'])
            ->with(['property:id,name', 'assignedUser:id,name,email'])
            ->select(['id', 'property_id', 'rule_key', 'severity', 'status', 'wcag_category', 'wcag_criteria', 'occurrence_count', 'last_detected_at', 'due_date', 'assigned_user_id'])
            ->get();

        $canAssign = $user->canEditProperty($property->id);
        $users = $canAssign
            ? User::query()->where('agency_id', $property->agency_id)->select(['id', 'name', 'email'])->orderBy('name')->get()
            : collect();

        return response()->json([
            'issues' => $issues,
            'users' => $users,
            'can_assign' => $canAssign,
        ]);
    }

    public function __invoke(Request $request, Property $property): JsonResponse
    {
        $user = $request->user();

        abort_unless($user->isSuperUser() || $user->agency_id === $property->agency_id, 403);

        $latest = IssueCluster::withoutGlobalScopes()
            ->where('property_id', $property->id)
            ->latest()
            ->first();

        if ($latest === null) {
            return response()->json([
                'status' => null,
                'clusters' => [],
                'total_clusters' => 0,
                'open_issues_analyzed' => 0,
                'generated_at' => null,
            ]);
        }

        return response()->json([
            'id' => $latest->id,
            'status' => $latest->status->value,
            'clusters' => $latest->clusters ?? [],
            'total_clusters' => $latest->total_clusters ?? 0,
            'open_issues_analyzed' => $latest->open_issues_analyzed ?? 0,
            'generated_at' => $latest->generated_at?->toIso8601String(),
            'error_message' => $latest->error_message,
        ]);
    }
}
