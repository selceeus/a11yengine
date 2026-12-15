<?php

namespace App\Jobs;

use App\Domain\Governance\AiGovernanceService;
use App\Enums\GovernanceReportStatus;
use App\Models\GovernanceReport;
use App\Services\CompletedActivityNotifier;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

class GenerateGovernanceReportJob implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $timeout = 300;

    public int $tries = 2;

    public int $uniqueFor = 300;

    /** @var array<int, int> */
    public array $backoff = [60, 120];

    public function __construct(public readonly GovernanceReport $report) {}

    public function uniqueId(): string
    {
        return (string) $this->report->id;
    }

    public function handle(AiGovernanceService $service): void
    {
        $this->report->update(['status' => GovernanceReportStatus::Processing]);

        $report = $this->report->fresh()->load('property');
        $service->generate($report);

        $scope = $report->property?->name
            ?? ($report->property_id === null ? 'Agency-wide' : "Property #{$report->property_id}");

        app(CompletedActivityNotifier::class)->forAgency(
            $this->report->agency_id,
            'Governance report completed',
            "{$scope} - Report #{$this->report->id}",
        );
    }

    public function failed(Throwable $e): void
    {
        $this->report->update([
            'status' => GovernanceReportStatus::Failed,
            'error_message' => substr($e->getMessage(), 0, 250),
        ]);
    }
}
