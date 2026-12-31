<?php

namespace App\Http\Controllers\Api;

use App\Domain\Scans\QueueScan;
use App\Enums\ScanStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\WordPressScanRequest;
use App\Models\Agency;
use App\Models\ApiKey;
use App\Models\Property;
use App\Models\Scan;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\ValidationException;

class WordPressScansController extends Controller
{
    /**
     * A queued or running scan older than this is treated as stalled and no longer blocks a new one.
     */
    private const ACTIVE_HOURS = 2;

    private const HISTORY_LIMIT = 20;

    public function index(string $propertySlug): JsonResponse
    {
        $property = $this->property($propertySlug);
        $scans = Scan::withoutGlobalScopes()
            ->where('agency_id', $property->agency_id)
            ->where('property_id', $property->id)
            ->orderByDesc('id')
            ->limit(self::HISTORY_LIMIT)
            ->get();

        return response()->json([
            'property' => $this->propertySummary($property),
            'data' => $scans->map(fn (Scan $scan): array => $this->scanSummary($scan))->all(),
            'generated_at' => now()->toISOString(),
        ]);
    }

    public function show(string $propertySlug, string $scan): JsonResponse
    {
        $property = $this->property($propertySlug);
        abort_if((string) (int) $scan !== $scan, 404);
        $scanModel = Scan::withoutGlobalScopes()
            ->where('agency_id', $property->agency_id)
            ->where('property_id', $property->id)
            ->findOrFail($scan);

        return response()->json([
            'property' => $this->propertySummary($property),
            'data' => $this->scanSummary($scanModel),
            'generated_at' => now()->toISOString(),
        ]);
    }

    public function store(WordPressScanRequest $request, string $propertySlug, QueueScan $queueScan): JsonResponse
    {
        $property = $this->property($propertySlug);
        $targetUrl = $request->validated('target_url');

        if ($targetUrl !== null && ! $this->belongsToProperty($property, $targetUrl)) {
            throw ValidationException::withMessages([
                'target_url' => 'The page must be on the same host as the property in A11yEngine.',
            ]);
        }

        [$scan, $duplicate] = Cache::lock("wordpress-scan:{$property->id}", 30)->block(5, function () use ($property, $targetUrl, $queueScan): array {
            $active = Scan::withoutGlobalScopes()
                ->where('property_id', $property->id)
                ->whereNull('scan_journey_id')
                ->where('target_url', $targetUrl)
                ->whereIn('status', [ScanStatus::Pending, ScanStatus::Running])
                ->where('created_at', '>=', now()->subHours(self::ACTIVE_HOURS))
                ->latest('id')
                ->first();

            return $active !== null
                ? [$active, true]
                : [$queueScan->handle(property: $property, targetUrl: $targetUrl, apiKey: app(ApiKey::class)), false];
        });

        return response()->json([
            'scan_id' => $scan->id,
            'property' => $this->propertySummary($property),
            'status' => $scan->status->value,
            'duplicate' => $duplicate,
            'message' => $duplicate ? 'A scan is already queued or running.' : 'Scan queued successfully.',
            'created_at' => $scan->created_at->toISOString(),
        ], $duplicate ? 200 : 201);
    }

    private function property(string $slug): Property
    {
        return Property::withoutGlobalScopes()
            ->where('agency_id', app(Agency::class)->id)
            ->where('slug', $slug)
            ->firstOrFail();
    }

    private function belongsToProperty(Property $property, string $url): bool
    {
        $host = parse_url($url, PHP_URL_HOST);

        return is_string($host) && strcasecmp($host, (string) parse_url($property->base_url, PHP_URL_HOST)) === 0;
    }

    /**
     * @return array<string, mixed>
     */
    private function propertySummary(Property $property): array
    {
        return ['id' => $property->id, 'name' => $property->name, 'slug' => $property->slug];
    }

    /**
     * Error messages can contain server details, so only the status is exposed.
     *
     * @return array<string, mixed>
     */
    private function scanSummary(Scan $scan): array
    {
        $unfinished = in_array($scan->status, [ScanStatus::Pending, ScanStatus::Running], true);
        $recent = $scan->created_at->gte(now()->subHours(self::ACTIVE_HOURS));

        return [
            'id' => $scan->id,
            'status' => $scan->status->value,
            'active' => $unfinished && $recent,
            'stalled' => $unfinished && ! $recent,
            'scope' => $scan->scan_journey_id !== null ? 'journey' : ($scan->target_url !== null ? 'page' : 'site'),
            'target_url' => $scan->target_url,
            'pages_scanned' => $scan->pages_scanned,
            'pages_discovered' => $scan->pages_discovered,
            'total_violations' => $scan->total_violations,
            'created_at' => $scan->created_at->toISOString(),
            'started_at' => $scan->started_at?->toISOString(),
            'completed_at' => $scan->completed_at?->toISOString(),
        ];
    }
}
