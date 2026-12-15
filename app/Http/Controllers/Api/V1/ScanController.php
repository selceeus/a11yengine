<?php

namespace App\Http\Controllers\Api\V1;

use App\Domain\Scans\QueueScan;
use App\Enums\ScanStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\StoreScanRequest;
use App\Http\Resources\V1\ScanResource;
use App\Models\Agency;
use App\Models\ApiKey;
use App\Models\Finding;
use App\Models\Property;
use App\Models\Scan;
use App\Models\ScanMetric;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ScanController extends Controller
{
    public function store(StoreScanRequest $request, Agency $agency, string $property, QueueScan $queueScan): JsonResponse
    {
        $propertyModel = Property::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('slug', $property)
            ->firstOrFail();

        $alreadyRunning = Scan::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('property_id', $propertyModel->id)
            ->whereIn('status', [ScanStatus::Pending, ScanStatus::Running])
            ->exists();

        if ($alreadyRunning) {
            return response()->json(['message' => 'A scan is already pending or running for this property.'], 409);
        }

        $scan = $queueScan->handle(
            property: $propertyModel,
            targetUrl: $request->validated('target_url'),
            journeyId: $request->validated('journey_id'),
            options: $request->safe()->only(['wcag_version', 'max_pages']),
            apiKey: app(ApiKey::class),
            actionsAcknowledged: $request->boolean('actions_acknowledged'),
            expectedJourneyFingerprint: $request->validated('journey_fingerprint'),
        );

        return response()->json([
            'data' => new ScanResource($scan->load('property:id,slug,name')),
        ], 201);
    }

    public function propertyScans(Agency $agency, string $property): AnonymousResourceCollection
    {
        $propertyModel = Property::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('slug', $property)
            ->firstOrFail();

        $scans = Scan::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('property_id', $propertyModel->id)
            ->with('property:id,slug,name')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->cursorPaginate(25);

        return ScanResource::collection($scans);
    }

    public function show(Agency $agency, string $scan): ScanResource
    {
        $scanModel = Scan::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->with('property:id,slug,name')
            ->findOrFail($scan);

        $severityCounts = Finding::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('scan_id', $scanModel->id)
            ->contributesToScanTotal()
            ->selectRaw('severity, COUNT(*) as count')
            ->groupBy('severity')
            ->pluck('count', 'severity')
            ->map(fn ($count): int => (int) $count)
            ->all();

        $experienceScore = ScanMetric::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('scan_id', $scanModel->id)
            ->where('metric_name', 'experience_score')
            ->whereNull('page_id')
            ->value('metric_value');

        $scanModel->setAttribute('severity_counts', $severityCounts);
        $scanModel->setAttribute('experience_score', $experienceScore);

        return new ScanResource($scanModel);
    }

    public function diff(Request $request, Agency $agency, string $scan): JsonResponse
    {
        $current = Scan::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->findOrFail($scan);

        $baselineId = $request->query('baseline', 'latest');
        if ($baselineId === 'latest') {
            $baseline = Scan::withoutGlobalScopes()
                ->where('agency_id', $agency->id)
                ->where('property_id', $current->property_id)
                ->where('status', ScanStatus::Completed)
                ->where('id', '!=', $current->id)
                ->latest('completed_at')
                ->first();
        } elseif (is_string($baselineId) && ctype_digit($baselineId)) {
            $baseline = Scan::withoutGlobalScopes()
                ->where('agency_id', $agency->id)
                ->where('property_id', $current->property_id)
                ->where('status', ScanStatus::Completed)
                ->whereKey($baselineId)
                ->firstOrFail();
        } else {
            return response()->json(['message' => 'The baseline must be "latest" or a scan ID.'], 422);
        }

        if ($baseline === null) {
            return response()->json([
                'data' => [
                    'scan_id' => $current->id,
                    'baseline_scan_id' => null,
                    'new_count' => 0,
                    'resolved_count' => 0,
                    'persisting_count' => 0,
                    'wcag_version_changed' => false,
                ],
            ]);
        }

        $currentFingerprints = Finding::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('scan_id', $current->id)
            ->pluck('fingerprint')
            ->flip();
        $baselineFingerprints = Finding::withoutGlobalScopes()
            ->where('agency_id', $agency->id)
            ->where('scan_id', $baseline->id)
            ->pluck('fingerprint')
            ->flip();

        $currentVersion = $current->scan_config['wcag_version'] ?? 'wcag22';
        $baselineVersion = $baseline->scan_config['wcag_version'] ?? 'wcag22';

        return response()->json([
            'data' => [
                'scan_id' => $current->id,
                'baseline_scan_id' => $baseline->id,
                'new_count' => $currentFingerprints->diffKeys($baselineFingerprints)->count(),
                'resolved_count' => $baselineFingerprints->diffKeys($currentFingerprints)->count(),
                'persisting_count' => $currentFingerprints->intersectByKeys($baselineFingerprints)->count(),
                'wcag_version_changed' => $currentVersion !== $baselineVersion,
                'current_wcag_version' => $currentVersion,
                'baseline_wcag_version' => $baselineVersion,
            ],
        ]);
    }
}
