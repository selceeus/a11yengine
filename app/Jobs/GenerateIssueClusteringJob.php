<?php

namespace App\Jobs;

use App\Domain\Issues\AiIssueClusterService;
use App\Enums\ClusterStatus;
use App\Models\IssueCluster;
use App\Services\CompletedActivityNotifier;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

class GenerateIssueClusteringJob implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $timeout = 300;

    public int $tries = 2;

    public int $uniqueFor = 300;

    /** @var array<int, int> */
    public array $backoff = [60, 120];

    public function __construct(public readonly IssueCluster $issueCluster) {}

    public function uniqueId(): string
    {
        return (string) $this->issueCluster->id;
    }

    public function handle(AiIssueClusterService $service): void
    {
        $this->issueCluster->update(['status' => ClusterStatus::Processing]);

        $cluster = $this->issueCluster->fresh()->load('property');
        $service->generate($cluster);

        app(CompletedActivityNotifier::class)->forAgency(
            $this->issueCluster->agency_id,
            'Issue clustering completed',
            $cluster->property?->name ?? "Property #{$cluster->property_id}",
        );
    }

    public function failed(Throwable $e): void
    {
        $this->issueCluster->update([
            'status' => ClusterStatus::Failed,
            'error_message' => substr($e->getMessage(), 0, 250),
        ]);
    }
}
