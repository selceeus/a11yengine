<?php

namespace App\Domain\Scans;

use App\Enums\ActivityLogEvent;
use App\Enums\ScanStatus;
use App\Jobs\RunScanJob;
use App\Models\ApiKey;
use App\Models\Property;
use App\Models\Scan;
use App\Services\ActivityLogger;
use App\Services\InteractiveJourneyQueueSafety;
use App\Services\IpSafetyChecker;
use App\Services\JourneyExecution;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class QueueScan
{
    public function __construct(
        private readonly IpSafetyChecker $ipSafetyChecker,
        private readonly JourneyExecution $journeyExecution,
        private readonly InteractiveJourneyQueueSafety $queueSafety,
    ) {}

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
        bool $actionsAcknowledged = false,
        ?string $expectedJourneyFingerprint = null,
    ): Scan {
        if ($targetUrl !== null && ! $this->ipSafetyChecker->isSafe($targetUrl, $errorMessage)
            && ! $this->ipSafetyChecker->isAllowedLocalCrawlerUrl($targetUrl)) {
            throw ValidationException::withMessages([
                'target_url' => $errorMessage ?? 'The target URL cannot be scanned.',
            ]);
        }

        $scanConfig = $property->defaultScanConfig()->merge(ScanConfig::fromArray($options));

        $scan = DB::transaction(function () use ($property, $targetUrl, $journeyId, $scanConfig, $actionsAcknowledged, $expectedJourneyFingerprint): Scan {
            $config = $scanConfig->toArray();
            if ($journeyId !== null) {
                $snapshot = $this->journeyExecution->lockForProperty($property, $journeyId);
                $this->journeyExecution->requireAcknowledgement($snapshot, $actionsAcknowledged);
                if ($snapshot['has_actions'] && $targetUrl !== null) {
                    throw ValidationException::withMessages([
                        'target_url' => 'A target URL cannot be combined with an interactive journey.',
                    ]);
                }
                if ($expectedJourneyFingerprint !== null && ! hash_equals($expectedJourneyFingerprint, $snapshot['fingerprint'])) {
                    throw ValidationException::withMessages([
                        'scan_journey_id' => 'This journey has changed. Review it and acknowledge it again.',
                    ]);
                }
                if ($snapshot['has_actions']) {
                    $this->queueSafety->validate();
                }
                $config['journey_fingerprint'] = $snapshot['fingerprint'];
                $config['journey_has_actions'] = $snapshot['has_actions'];
            }

            return Scan::create([
                'agency_id' => $property->agency_id,
                'organization_id' => $property->organization_id,
                'property_id' => $property->id,
                'target_url' => $targetUrl,
                'scan_journey_id' => $journeyId,
                'status' => ScanStatus::Pending,
                'scan_config' => $config,
            ]);
        });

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
