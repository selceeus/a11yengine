<?php

namespace App\Http\Controllers\Api;

use App\Enums\IssueStatus;
use App\Enums\ScanStatus;
use App\Http\Controllers\Controller;
use App\Models\Agency;
use App\Models\Finding;
use App\Models\Issue;
use App\Models\Property;
use App\Models\Scan;
use App\Models\ScanPage;
use Illuminate\Http\JsonResponse;

class WordPressIssuesController extends Controller
{
    public function findings(string $propertySlug, string $issue): JsonResponse
    {
        $agency = app(Agency::class);
        $property = Property::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('slug', $propertySlug)
            ->firstOrFail();
        $issueModel = Issue::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('property_id', $property->id)
            ->whereIn('status', IssueStatus::activeStatusValues())
            ->findOrFail($issue);

        $scan = Scan::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('property_id', $property->id)
            ->where('status', ScanStatus::Completed)
            ->whereHas('findings', fn ($query) => $query
                ->where('agency_id', $agency->id)
                ->where('property_id', $property->id)
                ->where('issue_id', $issueModel->id)
                ->where('page_url', $issueModel->page_url))
            ->orderByDesc('completed_at')
            ->orderByDesc('id')
            ->first();

        $findings = $scan === null ? collect() : Finding::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('property_id', $property->id)
            ->where('issue_id', $issueModel->id)
            ->where('page_url', $issueModel->page_url)
            ->where('scan_id', $scan->id)
            ->with('scanPage:id,agency_id,journey_step_key,journey_step_label')
            ->orderBy('id')
            ->limit(101)
            ->get();

        return response()->json([
            'property' => [
                'id' => $property->id,
                'name' => $property->name,
                'slug' => $property->slug,
            ],
            'issue_id' => $issueModel->id,
            'page_url' => $issueModel->page_url,
            'scan' => $scan === null ? null : [
                'id' => $scan->id,
                'completed_at' => $scan->completed_at?->toISOString(),
                'is_journey' => $scan->scan_journey_id !== null
                    || array_key_exists('journey_fingerprint', $scan->scan_config ?? [])
                    || ScanPage::withoutGlobalScopes()
                        ->where('agency_id', $agency->id)
                        ->where('scan_id', $scan->id)
                        ->whereNotNull('journey_step_key')
                        ->exists(),
            ],
            'data' => $findings->take(100)->map(fn (Finding $finding): array => [
                'id' => $finding->id,
                'element_identifier' => $finding->element_identifier,
                'message' => $finding->message,
                'detected_at' => $finding->detected_at?->toISOString(),
                'journey_step_key' => $finding->scanPage?->journey_step_key,
                'journey_step_label' => $finding->scanPage?->journey_step_label,
            ])->values()->all(),
            'truncated' => $findings->count() > 100,
            'generated_at' => now()->toISOString(),
        ]);
    }

    public function __invoke(string $propertySlug): JsonResponse
    {
        $agency = app(Agency::class);

        $property = Property::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('slug', $propertySlug)
            ->firstOrFail();

        $issues = Issue::withoutGlobalScopes()
            ->where('property_id', $property->id)
            ->whereIn('status', IssueStatus::activeStatusValues())
            ->orderByDesc('risk_weight')
            ->limit(50)
            ->get(['id', 'rule_key', 'page_url', 'severity', 'wcag_criteria', 'description', 'status', 'first_detected_at'])
            ->map(fn (Issue $i) => [
                'id' => $i->id,
                'rule_key' => $i->rule_key,
                'page_url' => $i->page_url,
                'severity' => $i->severity->value,
                'wcag_criteria' => $i->wcag_criteria,
                'description' => $i->description,
                'status' => $i->status->value,
                'first_detected_at' => $i->first_detected_at?->toISOString(),
            ])
            ->values()
            ->all();

        return response()->json([
            'property' => [
                'id' => $property->id,
                'name' => $property->name,
                'slug' => $property->slug,
            ],
            'data' => $issues,
            'generated_at' => now()->toISOString(),
        ]);
    }
}
