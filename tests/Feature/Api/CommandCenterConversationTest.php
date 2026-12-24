<?php

use App\Ai\Agents\InsightAgent;
use App\Enums\UserRole;
use App\Jobs\GenerateCommandCenterAnswer;
use App\Models\Agency;
use App\Models\CommandCenterConversation;
use App\Models\Organization;
use App\Models\Property;
use App\Models\User;
use App\Services\CommandCenterQueryService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;

uses(RefreshDatabase::class);

beforeEach(function (): void {
    Http::preventStrayRequests();
    Queue::fake();
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'name' => 'Allowed property',
    ]);
    $this->viewer = User::factory()->withRole(UserRole::Viewer, propertyId: $this->property->id)
        ->create(['agency_id' => $this->agency->id]);
});

it('saves a private conversation and queues an answer', function (): void {
    $this->getJson(route('command-center.conversations.index'))->assertUnauthorized();
    $response = $this->actingAs($this->viewer)
        ->postJson(route('command-center.conversations.store'), ['question' => 'What needs attention?'])
        ->assertAccepted()->assertJsonPath('messages.1.status', 'pending');

    Queue::assertPushed(GenerateCommandCenterAnswer::class);
    $this->postJson(route('command-center.conversations.store'), [
        'question' => 'Again?', 'conversation_id' => $response->json('id'),
    ])->assertConflict();
    $other = User::factory()->withRole(UserRole::Viewer, propertyId: $this->property->id)
        ->create(['agency_id' => $this->agency->id]);
    $this->actingAs($other)->getJson(route('command-center.conversations.show', $response->json('id')))
        ->assertNotFound();
});

it('does not expose saved answers after access changes', function (): void {
    $response = $this->actingAs($this->viewer)
        ->postJson(route('command-center.conversations.store'), ['question' => 'Which properties?'])
        ->assertAccepted();
    $this->viewer->roles()->delete();

    $this->getJson(route('command-center.conversations.show', $response->json('id')))->assertNotFound();
    $answer = CommandCenterConversation::query()->findOrFail($response->json('id'))
        ->messages()->where('role', 'assistant')->firstOrFail();
    expect(fn () => (new GenerateCommandCenterAnswer($answer->id))->handle(app(CommandCenterQueryService::class)))
        ->toThrow(RuntimeException::class, 'access scope changed');
});

it('hides an agency administrator conversation when a property leaves the agency', function (): void {
    $admin = User::factory()->withRole(UserRole::AgencyAdmin, agencyId: $this->agency->id)
        ->create(['agency_id' => $this->agency->id]);
    $response = $this->actingAs($admin)
        ->postJson(route('command-center.conversations.store'), ['question' => 'Which properties?'])
        ->assertAccepted();
    $otherAgency = Agency::factory()->create();
    $otherOrganization = Organization::factory()->create(['agency_id' => $otherAgency->id]);
    $this->property->update(['agency_id' => $otherAgency->id, 'organization_id' => $otherOrganization->id]);

    $this->getJson(route('command-center.conversations.show', $response->json('id')))->assertNotFound();
    $answer = CommandCenterConversation::query()->findOrFail($response->json('id'))
        ->messages()->where('role', 'assistant')->firstOrFail();
    expect(fn () => (new GenerateCommandCenterAnswer($answer->id))->handle(app(CommandCenterQueryService::class)))
        ->toThrow(RuntimeException::class, 'access scope changed');
});

it('uses bounded authorized evidence and validates response citations', function (): void {
    Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'name' => 'Private property',
    ]);
    $response = $this->actingAs($this->viewer)
        ->postJson(route('command-center.conversations.store'), ['question' => 'Which properties?']);
    $answer = CommandCenterConversation::query()->findOrFail($response->json('id'))
        ->messages()->where('role', 'assistant')->firstOrFail();
    InsightAgent::fake([['answer' => 'Your accessible properties.', 'source_ids' => ['properties']]]);

    (new GenerateCommandCenterAnswer($answer->id))->handle(app(CommandCenterQueryService::class));
    expect($answer->fresh()->status)->toBe('completed')
        ->and(json_encode($answer->fresh()->sources))->toContain('Allowed property')
        ->not->toContain('Private property');
});

it('rejects invented sources', function (): void {
    $response = $this->actingAs($this->viewer)
        ->postJson(route('command-center.conversations.store'), ['question' => 'Which properties?']);
    $answer = CommandCenterConversation::query()->findOrFail($response->json('id'))
        ->messages()->where('role', 'assistant')->firstOrFail();
    InsightAgent::fake([['answer' => 'Incorrect.', 'source_ids' => ['invented']]]);
    $job = new GenerateCommandCenterAnswer($answer->id);

    expect(fn () => $job->handle(app(CommandCenterQueryService::class)))->toThrow(RuntimeException::class);
    $job->failed(new RuntimeException('provider details'));
    expect($answer->fresh()->status)->toBe('failed')
        ->and($answer->fresh()->content)->not->toContain('provider details');
});
