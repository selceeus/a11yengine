<?php

use App\Domain\Content\AiContentAuditService;
use App\Domain\Governance\AiGovernanceService;
use App\Domain\Issues\AiIssueClusterService;
use App\Domain\Risk\AiRiskAdvisorService;
use App\Jobs\GenerateAiAuditJob;
use App\Jobs\GenerateContentAuditJob;
use App\Jobs\GenerateGovernanceReportJob;
use App\Jobs\GenerateIssueClusteringJob;
use App\Jobs\GenerateRiskAdvisoryJob;
use App\Jobs\PushIssueToIntegrationJob;
use App\Models\Agency;
use App\Models\Audit;
use App\Models\ContentAudit;
use App\Models\GovernanceReport;
use App\Models\Integration;
use App\Models\Issue;
use App\Models\IssueCluster;
use App\Models\Organization;
use App\Models\Property;
use App\Models\RiskAdvisory;
use App\Models\User;
use App\Services\AiAuditService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;

it('adds completed generated activities to agency users notifications without email', function (
    string $modelClass,
    string $jobClass,
    string $serviceClass,
    string $title,
): void {
    Mail::fake();
    $agency = Agency::factory()->create();
    $organization = Organization::factory()->create(['agency_id' => $agency->id]);
    $property = Property::factory()->for($agency)->for($organization)->create();
    $user = User::factory()->create(['agency_id' => $agency->id]);
    $colleague = User::factory()->create(['agency_id' => $agency->id]);
    $outsider = User::factory()->create();
    $model = $modelClass::factory()->create([
        'agency_id' => $agency->id,
        'organization_id' => $organization->id,
        'property_id' => $property->id,
    ]);

    $service = $this->mock($serviceClass);
    $service->shouldReceive('generate')->once()->andReturnUsing(
        function (Model $generated): void {
            $generated->update(['status' => 'completed']);
        },
    );

    (new $jobClass($model))->handle($service);

    $this->actingAs($user)->getJson(route('api.notifications.index'))
        ->assertOk()
        ->assertJsonPath('data.0.data.title', $title);
    expect($user->notifications()->count())->toBe(1)
        ->and($colleague->notifications()->count())->toBe(1)
        ->and($outsider->notifications()->count())->toBe(0);
    Mail::assertNothingOutgoing();
})->with([
    'audit report' => [Audit::class, GenerateAiAuditJob::class, AiAuditService::class, 'Audit report completed'],
    'governance report' => [GovernanceReport::class, GenerateGovernanceReportJob::class, AiGovernanceService::class, 'Governance report completed'],
    'content audit' => [ContentAudit::class, GenerateContentAuditJob::class, AiContentAuditService::class, 'Content audit completed'],
    'issue clusters' => [IssueCluster::class, GenerateIssueClusteringJob::class, AiIssueClusterService::class, 'Issue clustering completed'],
    'risk advisory' => [RiskAdvisory::class, GenerateRiskAdvisoryJob::class, AiRiskAdvisorService::class, 'Risk advisory completed'],
]);

it('does not send a completion notification when generation fails', function (): void {
    $agency = Agency::factory()->create();
    $user = User::factory()->create(['agency_id' => $agency->id]);
    $report = GovernanceReport::factory()->create(['agency_id' => $agency->id]);
    $service = $this->mock(AiGovernanceService::class);
    $service->shouldReceive('generate')->once()->andThrow(new RuntimeException('Generation failed'));

    expect(fn () => (new GenerateGovernanceReportJob($report))->handle($service))
        ->toThrow(RuntimeException::class, 'Generation failed');
    expect($user->notifications()->count())->toBe(0);
});

it('describes a scheduled agency-wide governance report', function (): void {
    $agency = Agency::factory()->create();
    $user = User::factory()->create(['agency_id' => $agency->id]);
    $report = GovernanceReport::factory()->agencyScope()->create([
        'agency_id' => $agency->id,
        'organization_id' => null,
        'is_scheduled' => true,
    ]);
    $service = $this->mock(AiGovernanceService::class);
    $service->shouldReceive('generate')->once()->andReturnUsing(
        function (GovernanceReport $generated): void {
            $generated->update(['status' => 'completed']);
        },
    );

    (new GenerateGovernanceReportJob($report))->handle($service);

    expect($user->notifications()->firstOrFail()->data['description'])
        ->toBe("Agency-wide - Report #{$report->id}");
});

it('notifies once when an issue is sent to an integration', function (): void {
    Http::fake(['*' => Http::response(['key' => 'A11Y-123'], 201)]);
    $agency = Agency::factory()->create();
    $user = User::factory()->create(['agency_id' => $agency->id]);
    $issue = Issue::factory()->create(['agency_id' => $agency->id, 'rule_key' => 'image-alt']);
    $integration = Integration::factory()->create(['agency_id' => $agency->id, 'settings' => []]);
    $job = new PushIssueToIntegrationJob($issue, $integration);

    $job->handle();
    $job->handle();

    expect($user->notifications()->count())->toBe(1)
        ->and($user->notifications()->firstOrFail()->data)
        ->toMatchArray(['title' => 'Issue sent to integration', 'description' => 'image-alt']);
    Http::assertSentCount(1);
});
