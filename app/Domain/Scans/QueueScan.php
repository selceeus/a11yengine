<?php

namespace App\Domain\Scans;

use App\Enums\ActivityLogEvent;
use App\Enums\ScanStatus;
use App\Jobs\RunScanJob;
use App\Models\ApiKey;
use App\Models\Property;
use App\Models\Scan;
use App\Models\ScanJourney;
use App\Services\ActivityLogger;
use App\Services\IpSafetyChecker;
use Illuminate\Validation\ValidationException;

class QueueScan
{
    public function __construct(private readonly IpSafetyChecker $ipSafetyChecker) {}

    /**
     * @param  array<string, mixed>  $options
     */
    public function handle(
        Property $property,
        ?string $targetUrl = null,
        ?int $journeyId = null,
        array $options = [],
        ?ApiKey $apiKey = null,
        ?array $systemMetadata = null,
    ): Scan {
        if ($targetUrl !== null && ! $this->ipSafetyChecker->isSafe($targetUrl, $errorMessage)) {
            throw ValidationException::withMessages([
                'target_url' => $errorMessage ?? 'The target URL cannot be scanned.',
            ]);
        }

        if ($journeyId !== null) {
            ScanJourney::query()
                ->where('agency_id', $property->agency_id)
                ->where('property_id', $property->id)
                ->findOrFail($journeyId);
        }

        $scanConfig = $property->defaultScanConfig()->merge(ScanConfig::fromArray($options));

        $scan = Scan::create([
            'agency_id' => $property->agency_id,
            'organization_id' => $property->organization_id,
            'property_id' => $property->id,
            'target_url' => $targetUrl,
            'scan_journey_id' => $journeyId,
            'status' => ScanStatus::Pending,
            'scan_config' => $scanConfig->toArray(),
        ]);

        RunScanJob::dispatch($scan);

        if ($apiKey !== null) {
            ActivityLogger::logForApiKey(
                $apiKey,
                ActivityLogEvent::ScanStarted,
                $scan,
                $property->name,
            );
        } elseif ($systemMetadata !== null) {
            ActivityLogger::system(
                $property->agency_id,
                ActivityLogEvent::ScanStarted,
                $scan,
                $property->name,
                $systemMetadata,
            );
        } else {
            ActivityLogger::log(ActivityLogEvent::ScanStarted, $scan, $property->name);
        }

        return $scan;
    }
}
