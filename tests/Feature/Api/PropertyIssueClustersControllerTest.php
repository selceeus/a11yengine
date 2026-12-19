<?php

use App\Enums\ClusterStatus;
use App\Enums\UserRole;
use App\Models\Agency;
use App\Models\Issue;
use App\Models\IssueCluster;
use App\Models\Organization;
use App\Models\Property;
use App\Models\User;

uses(Illuminate\Foundation\Testing\RefreshDatabase::class);

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
    ]);
    $this->actor = User::factory()
        ->withRole(UserRole::Viewer, propertyId: $this->property->id)
        ->create(['agency_id' => $this->agency->id]);
});

// ── Authentication ────────────────────────────────────────────────────────────

it('requires authentication', function (): void {
    $this->getJson(route('api.properties.issue-clusters', $this->property))
        ->assertUnauthorized();
});

// ── Authorization ─────────────────────────────────────────────────────────────

it('returns 404 for a user from another agency (TenantScope hides the property)', function (): void {
    $outsider = User::factory()->create(['agency_id' => Agency::factory()->create()->id]);

    $this->actingAs($outsider)
        ->getJson(route('api.properties.issue-clusters', $this->property))
        ->assertNotFound();
});

it('forbids a same-agency user outside the property scope', function (): void {
    $otherProperty = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
    ]);

    $this->actingAs($this->actor)
        ->getJson(route('api.properties.issue-clusters', $otherProperty))
        ->assertForbidden();
});

// ── Empty state ───────────────────────────────────────────────────────────────

it('returns empty state when no clusters have been generated', function (): void {
    $this->actingAs($this->actor)
        ->getJson(route('api.properties.issue-clusters', $this->property))
        ->assertOk()
        ->assertJson([
            'status' => null,
            'clusters' => [],
            'total_clusters' => 0,
            'open_issues_analyzed' => 0,
            'generated_at' => null,
        ]);
});

// ── Data retrieval ────────────────────────────────────────────────────────────

it('returns the latest cluster report for the property', function (): void {
    IssueCluster::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'status' => ClusterStatus::Completed,
        'total_clusters' => 3,
        'open_issues_analyzed' => 12,
    ]);

    $this->actingAs($this->actor)
        ->getJson(route('api.properties.issue-clusters', $this->property))
        ->assertOk()
        ->assertJsonPath('status', 'completed')
        ->assertJsonPath('total_clusters', 3)
        ->assertJsonPath('open_issues_analyzed', 12);
});

it('returns only the most recent report when multiple exist', function (): void {
    IssueCluster::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'status' => ClusterStatus::Completed,
        'total_clusters' => 2,
        'created_at' => now()->subDay(),
    ]);

    $latest = IssueCluster::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'status' => ClusterStatus::Completed,
        'total_clusters' => 5,
        'created_at' => now(),
    ]);

    $this->actingAs($this->actor)
        ->getJson(route('api.properties.issue-clusters', $this->property))
        ->assertOk()
        ->assertJsonPath('id', $latest->id)
        ->assertJsonPath('total_clusters', 5);
});

it('exposes the error_message for a failed cluster report', function (): void {
    IssueCluster::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'status' => ClusterStatus::Failed,
        'error_message' => 'AI quota exceeded.',
    ]);

    $this->actingAs($this->actor)
        ->getJson(route('api.properties.issue-clusters', $this->property))
        ->assertOk()
        ->assertJsonPath('status', 'failed')
        ->assertJsonPath('error_message', 'AI quota exceeded.');
});

it('returns only available issues belonging to the selected cluster and property', function (): void {
    $issue = Issue::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    $otherProperty = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
    ]);
    $otherIssue = Issue::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $otherProperty->id,
    ]);
    $deletedIssue = Issue::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    $deletedIssue->delete();
    $report = IssueCluster::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'clusters' => [
            ['issue_ids' => [$otherIssue->id]],
            ['issue_ids' => [$issue->id, $otherIssue->id, $deletedIssue->id]],
        ],
    ]);

    $this->actingAs($this->actor)
        ->getJson(route('api.properties.issue-clusters.issues', [$this->property, $report, 1]))
        ->assertOk()
        ->assertJsonCount(1, 'issues')
        ->assertJsonPath('issues.0.id', $issue->id)
        ->assertJsonPath('issues.0.property.name', $this->property->name)
        ->assertJsonPath('can_assign', false)
        ->assertJsonCount(0, 'users');

    $editor = User::factory()->withRole(UserRole::Editor, propertyId: $this->property->id)
        ->create(['agency_id' => $this->agency->id]);
    $otherUser = User::factory()->create(['agency_id' => Agency::factory()->create()->id]);
    $this->actingAs($editor)
        ->getJson(route('api.properties.issue-clusters.issues', [$this->property, $report, 1]))
        ->assertOk()
        ->assertJsonPath('can_assign', true)
        ->assertJsonFragment(['id' => $editor->id, 'name' => $editor->name, 'email' => $editor->email])
        ->assertJsonMissing(['email' => $otherUser->email]);
});

it('rejects inaccessible reports, invalid indexes, and malformed cluster IDs', function (): void {
    $otherProperty = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
    ]);
    $report = IssueCluster::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
        'clusters' => [['issue_ids' => [[1]]]],
    ]);
    $url = route('api.properties.issue-clusters.issues', [$this->property, $report, 0]);

    $this->getJson($url)->assertUnauthorized();
    $this->actingAs($this->actor)->getJson($url)->assertUnprocessable();
    $this->getJson(route('api.properties.issue-clusters.issues', [$this->property, $report, 3]))->assertNotFound();
    $this->getJson(route('api.properties.issue-clusters.issues', [$otherProperty, $report, 0]))->assertForbidden();
    $outsider = User::factory()->create(['agency_id' => Agency::factory()->create()->id]);
    $this->actingAs($outsider)->getJson($url)->assertForbidden();
});
