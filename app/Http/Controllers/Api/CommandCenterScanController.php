<?php

namespace App\Http\Controllers\Api;

use App\Domain\Scans\QueueScan;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreCommandCenterScanRequest;
use App\Models\CommandCenterAction;
use App\Models\Property;
use App\Models\Scan;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class CommandCenterScanController extends Controller
{
    public function preview(Request $request, Property $property): JsonResponse
    {
        Gate::authorize('create', [Scan::class, $property]);

        return response()->json($this->previewData($property));
    }

    public function store(StoreCommandCenterScanRequest $request, QueueScan $queueScan): JsonResponse
    {
        $property = Property::query()->findOrFail($request->validated('property_id'));
        Gate::authorize('create', [Scan::class, $property]);

        $preview = $this->previewData($property);
        abort_unless(hash_equals($preview['fingerprint'], $request->validated('preview_fingerprint')), 409,
            'The property or scan settings changed. Review them again before starting.');

        $action = CommandCenterAction::query()->firstOrCreate([
            'user_id' => $request->user()->id,
            'request_key' => $request->validated('request_key'),
        ], [
            'property_id' => $property->id,
            'preview_fingerprint' => $preview['fingerprint'],
        ]);

        abort_if($action->property_id !== $property->id || ! hash_equals($action->preview_fingerprint, $preview['fingerprint']), 409,
            'This request identifier belongs to another action.');

        if (! $action->wasRecentlyCreated) {
            abort_if($action->scan_id === null, 409,
                'This request may already have started. Check the scans list before trying again.');

            $scan = Scan::query()->findOrFail($action->scan_id);
            Gate::authorize('view', $scan);

            return response()->json($this->scanData($scan));
        }

        $scan = $queueScan->handle(property: $property);
        $action->update(['scan_id' => $scan->id]);

        return response()->json($this->scanData($scan), 202);
    }

    public function show(Scan $scan): JsonResponse
    {
        Gate::authorize('view', $scan);

        return response()->json($this->scanData($scan));
    }

    /**
     * @return array{property_id: int, name: string, base_url: string, settings: array<string, mixed>, fingerprint: string}
     */
    private function previewData(Property $property): array
    {
        $data = [
            'property_id' => $property->id,
            'name' => $property->name,
            'base_url' => $property->base_url,
            'settings' => $property->defaultScanConfig()->toArray(),
        ];

        return [...$data, 'fingerprint' => hash('sha256', json_encode($data, JSON_THROW_ON_ERROR))];
    }

    /**
     * @return array{id: int, status: string, url: string}
     */
    private function scanData(Scan $scan): array
    {
        return ['id' => $scan->id, 'status' => $scan->status->value, 'url' => route('scans.show', $scan)];
    }
}
