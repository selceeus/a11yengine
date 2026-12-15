<?php

use App\Ai\Agents\InsightAgent;
use App\Enums\UserRole;
use App\Jobs\GenerateInsightAnswerJob;
use App\Models\Agency;
use App\Models\Audit;
use App\Models\GovernanceReport;
use App\Models\InsightConversation;
use App\Models\Issue;
use App\Models\Property;
use App\Models\PropertyRiskSnapshot;
use App\Models\Scan;
use App\Models\User;
use App\Services\InsightContextService;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;

beforeEach(function (): void {
    Http::preventStrayRequests();
    Queue::fake();
    $this->agency = Agency::factory()->create();
    $this->admin = User::factory()->withRole(UserRole::AgencyAdmin, agencyId: $this->agency->id)
        ->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()->create(['agency_id' => $this->agency->id, 'name' => 'Agency website']);
});

it('requires authentication and agency administrator access', function (): void {
    $this->getJson(route('insights.index'))->assertUnauthorized();
    $member = User::factory()->create(['agency_id' => $this->agency->id]);
    $this->actingAs($member)->getJson(route('insights.index'))->assertForbidden();
    $this->postJson(route('insights.store'), ['question' => 'Which properties need attention?'])->assertForbidden();
});

it('saves a private conversation and queues an answer without calling AI', function (): void {
    $response = $this->actingAs($this->admin)->postJson(route('insights.store'), [
        'question' => 'What needs attention?', 'property_id' => $this->property->id,
    ])->assertAccepted();
    $conversation = InsightConversation::query()->findOrFail($response->json('conversation_id'));
    expect($conversation->user_id)->toBe($this->admin->id)
        ->and($conversation->agency_id)->toBe($this->agency->id)
        ->and($conversation->property_id)->toBe($this->property->id);
    $messages = $conversation->messages()->orderBy('id')->get();
    expect($messages)->toHaveCount(2)
        ->and($messages[0]->content)->toBe('What needs attention?')
        ->and($messages[1]->status)->toBe('pending');
    Queue::assertPushed(GenerateInsightAnswerJob::class);
});

it('rejects foreign properties and empty or oversized questions', function (): void {
    $foreign = Property::factory()->create();
    $this->actingAs($this->admin)->postJson(route('insights.store'), [
        'question' => 'Insights?', 'property_id' => $foreign->id,
    ])->assertUnprocessable()->assertJsonValidationErrors('property_id');
    foreach (['', '   ', str_repeat('a', 2001)] as $question) {
        $this->postJson(route('insights.store'), ['question' => $question])
            ->assertUnprocessable()->assertJsonValidationErrors('question');
    }
    expect(InsightConversation::query()->count())->toBe(0);
});

it('never exposes or continues another admins conversations', function (): void {
    $otherAdmin = User::factory()->withRole(UserRole::AgencyAdmin, agencyId: $this->agency->id)
        ->create(['agency_id' => $this->agency->id]);
    $conversation = InsightConversation::query()->create([
        'agency_id' => $this->agency->id, 'user_id' => $otherAdmin->id, 'title' => 'Private question',
    ]);
    $this->actingAs($this->admin)->getJson(route('insights.index'))
        ->assertOk()->assertJsonCount(0, 'conversations');
    $this->getJson(route('insights.show', $conversation->id))->assertNotFound();
    $this->postJson(route('insights.store'), [
        'question' => 'Continue', 'conversation_id' => $conversation->id,
    ])->assertNotFound();

    $conversation->update(['user_id' => $this->admin->id, 'agency_id' => Agency::factory()->create()->id]);
    $this->getJson(route('insights.show', $conversation->id))->assertNotFound();
});

it('prevents concurrent answers and preserves the original property scope', function (): void {
    $response = $this->actingAs($this->admin)->postJson(route('insights.store'), [
        'question' => 'Priorities?', 'property_id' => $this->property->id,
    ])->assertAccepted();
    $id = $response->json('conversation_id');
    $this->postJson(route('insights.store'), ['question' => 'Again?', 'conversation_id' => $id])
        ->assertConflict();
    $conversation = InsightConversation::query()->findOrFail($id);
    $conversation->messages()->where('role', 'assistant')->update(['status' => 'completed', 'content' => 'Answer']);
    $this->postJson(route('insights.store'), ['question' => 'Follow up?', 'conversation_id' => $id])
        ->assertAccepted();
    expect($conversation->fresh()->property_id)->toBe($this->property->id)
        ->and($conversation->messages()->count())->toBe(4);
});

it('retrieves exact scoped totals, latest records and bounded historical evidence', function (): void {
    Issue::factory()->count(2)->create([
        'agency_id' => $this->agency->id, 'organization_id' => $this->property->organization_id,
        'property_id' => $this->property->id, 'description' => 'Contrast is insufficient',
        'severity' => 'critical', 'occurrence_count' => 3,
    ]);
    $foreign = Property::factory()->create(['name' => 'Other agency secret']);
    Issue::factory()->create(['property_id' => $foreign->id, 'description' => 'Foreign secret']);
    Scan::factory()->create([
        'agency_id' => $this->agency->id, 'organization_id' => $this->property->organization_id,
        'property_id' => $this->property->id, 'status' => 'completed',
        'completed_at' => now()->subDay(), 'total_violations' => 9,
    ]);
    Scan::factory()->create([
        'agency_id' => $this->agency->id, 'organization_id' => $this->property->organization_id,
        'property_id' => $this->property->id, 'status' => 'completed',
        'completed_at' => now(), 'total_violations' => 6,
    ]);
    Audit::factory()->completed()->create([
        'agency_id' => $this->agency->id, 'organization_id' => $this->property->organization_id,
        'property_id' => $this->property->id, 'executive_summary' => 'Scoped audit summary',
    ]);
    GovernanceReport::factory()->create([
        'agency_id' => $this->agency->id, 'property_id' => $this->property->id,
        'status' => 'completed', 'executive_narrative' => 'Scoped governance narrative', 'generated_at' => now(),
    ]);
    foreach ([['date' => now()->subDays(30), 'score' => 40], ['date' => now(), 'score' => 70]] as $snapshot) {
        PropertyRiskSnapshot::query()->create([
            'property_id' => $this->property->id, 'risk_score' => $snapshot['score'],
            'open_issue_count' => 2, 'snapshot_date' => $snapshot['date'],
        ]);
    }
    $result = app(InsightContextService::class)->retrieve($this->agency->id, null, 'Contrast');
    $sources = collect($result['sources'])->keyBy('id');
    expect($sources['portfolio']['data']['property_count'])->toBe(1)
        ->and((int) $sources['portfolio']['data']['issues_by_status_and_severity'][0]['issue_count'])->toBe(2)
        ->and($sources['property-'.$this->property->id]['data']['latest_completed_scan']['total_violations'])->toBe(6)
        ->and($sources['property-'.$this->property->id]['data']['risk_history_90_days']['latest']['risk_score'])->toBe(70)
        ->and(json_encode($result))->toContain('Scoped audit summary', 'Scoped governance narrative')
        ->not->toContain('Other agency secret', 'Foreign secret');
});

it('persists validated answers and server-owned citation links', function (): void {
    $colleague = User::factory()->create(['agency_id' => $this->agency->id]);
    $response = $this->actingAs($this->admin)->postJson(route('insights.store'), ['question' => 'Priorities?']);
    $conversation = InsightConversation::query()->findOrFail($response->json('conversation_id'));
    $answer = $conversation->messages()->where('role', 'assistant')->firstOrFail();
    InsightAgent::fake([['answer' => 'Review your current issues.', 'source_ids' => ['portfolio']]]);
    (new GenerateInsightAnswerJob($answer->id))->handle(app(InsightContextService::class));
    expect($answer->fresh()->status)->toBe('completed')
        ->and($answer->fresh()->sources[0]['url'])->toBe(route('properties.index'))
        ->and($this->admin->notifications()->firstOrFail()->data['title'])->toBe('Insights answer completed')
        ->and($colleague->notifications()->count())->toBe(0);
    $this->getJson(route('insights.show', $conversation->id))
        ->assertOk()->assertJsonPath('messages.1.content', 'Review your current issues.');
});

it('keeps portfolio totals complete when detailed retrieval is capped', function (): void {
    Property::factory()->count(20)->create(['agency_id' => $this->agency->id]);
    $result = app(InsightContextService::class)->retrieve($this->agency->id, null, 'Priorities?');
    $sources = collect($result['sources']);
    expect($sources->firstWhere('id', 'portfolio')['data']['property_count'])->toBe(21)
        ->and($sources->filter(fn (array $source) => str_starts_with($source['id'], 'property-')))->toHaveCount(20)
        ->and($result['coverage'])->toContain('all 21 properties', 'not exhaustive');
});

it('rejects invented citations and exposes a safe failure message', function (): void {
    $response = $this->actingAs($this->admin)->postJson(route('insights.store'), ['question' => 'Priorities?']);
    $conversation = InsightConversation::query()->findOrFail($response->json('conversation_id'));
    $answer = $conversation->messages()->where('role', 'assistant')->firstOrFail();
    InsightAgent::fake([['answer' => 'Invented answer', 'source_ids' => ['foreign-property']]]);
    $job = new GenerateInsightAnswerJob($answer->id);
    expect(fn () => $job->handle(app(InsightContextService::class)))->toThrow(RuntimeException::class);
    $job->failed(new RuntimeException('Sensitive provider diagnostic'));
    expect($answer->fresh()->status)->toBe('failed')
        ->and($answer->fresh()->content)->not->toContain('Sensitive provider diagnostic');
});

it('rechecks agency access when the queued answer executes', function (): void {
    $response = $this->actingAs($this->admin)->postJson(route('insights.store'), ['question' => 'Priorities?']);
    $answer = InsightConversation::query()->findOrFail($response->json('conversation_id'))
        ->messages()->where('role', 'assistant')->firstOrFail();
    $this->admin->roles()->delete();
    expect(fn () => (new GenerateInsightAnswerJob($answer->id))->handle(app(InsightContextService::class)))
        ->toThrow(RuntimeException::class, 'no longer has agency access');
});
