<?php

use App\Models\Agency;
use App\Models\IssueCluster;
use App\Models\Organization;
use App\Models\Property;
use App\Models\User;
use App\Services\PdfRenderer;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;

uses(RefreshDatabase::class);

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
    ]);
    $this->cluster = IssueCluster::factory()->completed()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
    $this->actor = User::factory()->create(['agency_id' => $this->agency->id]);
});

// ── show ──────────────────────────────────────────────────────────────────────

it('renders the issue cluster show page for an authenticated user', function (): void {
    $this->actingAs($this->actor)
        ->get(route('issue-clusters.show', $this->cluster))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('issue-clusters/show')
            ->has('cluster')
        );
});

it('includes cluster data in the show page', function (): void {
    $this->actingAs($this->actor)
        ->get(route('issue-clusters.show', $this->cluster))
        ->assertInertia(fn (Assert $page) => $page
            ->where('cluster.id', $this->cluster->id)
            ->where('cluster.status', 'completed')
            ->has('cluster.clusters')
            ->has('cluster.property')
        );
});

it('returns 404 when a user from another agency tries to view the cluster (tenant scope)', function (): void {
    $otherAgency = Agency::factory()->create();
    $otherUser = User::factory()->create(['agency_id' => $otherAgency->id]);

    $this->actingAs($otherUser)
        ->get(route('issue-clusters.show', $this->cluster))
        ->assertNotFound();
});

it('redirects unauthenticated users to the login page', function (): void {
    $this->get(route('issue-clusters.show', $this->cluster))
        ->assertRedirect(route('login'));
});

it('exports completed cluster reports as JSON and spreadsheet-safe CSV', function (): void {
    $clusters = $this->cluster->clusters;
    $clusters[0]['cluster_name'] = '=unsafe';
    $clusters[0]['ai_notes'] = "  +formula\n\"quoted\"";
    $this->cluster->update(['clusters' => $clusters]);

    $this->actingAs($this->actor)
        ->get(route('issue-clusters.export', [$this->cluster, 'json']))
        ->assertOk()
        ->assertHeader('content-type', 'application/json')
        ->assertJsonPath('property.id', $this->property->id)
        ->assertJsonPath('clusters.0.cluster_name', '=unsafe')
        ->assertJsonPath('clusters.0.issue_ids', [1, 2, 3]);

    $csv = $this->get(route('issue-clusters.export', [$this->cluster, 'csv']))
        ->assertOk()
        ->assertHeader('content-type', 'text/csv; charset=UTF-8')
        ->streamedContent();

    $handle = fopen('php://temp', 'r+');
    fwrite($handle, $csv);
    rewind($handle);
    $headers = fgetcsv($handle);
    $row = array_combine($headers, fgetcsv($handle));
    fclose($handle);

    expect($row['Cluster'])->toBe("'=unsafe")
        ->and($row['Notes'])->toBe("'  +formula\n\"quoted\"")
        ->and($row['Issue IDs'])->toBe('1, 2, 3')
        ->and($row['Affected pages'])->toBe('5');
});

it('exports accessible HTML and uses the tagged PDF renderer', function (): void {
    $clusters = $this->cluster->clusters;
    $clusters[0]['cluster_name'] = '<script>alert(1)</script>';
    $this->cluster->update(['clusters' => $clusters]);

    $this->actingAs($this->actor)
        ->get(route('issue-clusters.export', [$this->cluster, 'html']))
        ->assertOk()
        ->assertHeader('content-type', 'text/html; charset=utf-8')
        ->assertSee('<html lang="en">', false)
        ->assertSee('<h2 id="clusters-heading">Identified clusters</h2>', false)
        ->assertSee('&lt;script&gt;alert(1)&lt;/script&gt;', false)
        ->assertSee('Issue IDs');

    $this->mock(PdfRenderer::class)
        ->shouldReceive('render')
        ->once()
        ->withArgs(fn (string $html): bool => str_contains($html, 'Identified clusters')
            && str_contains($html, '&lt;script&gt;alert(1)&lt;/script&gt;'))
        ->andReturn('%PDF-1.7 test document');

    $this->get(route('issue-clusters.export', [$this->cluster, 'pdf']))
        ->assertOk()
        ->assertHeader('content-type', 'application/pdf')
        ->assertSee('%PDF-1.7 test document', false);
});

it('limits exports to authorized users and completed reports', function (): void {
    $url = route('issue-clusters.export', [$this->cluster, 'json']);
    $this->get($url)->assertRedirect(route('login'));

    $otherUser = User::factory()->create(['agency_id' => Agency::factory()->create()->id]);
    $this->actingAs($otherUser)->get($url)->assertNotFound();
    $this->actingAs($this->actor)
        ->get(route('issue-clusters.export', [$this->cluster, 'txt']))
        ->assertNotFound();

    $this->cluster->update(['status' => 'failed']);
    $this->get($url)->assertNotFound();

    $this->cluster->update(['status' => 'completed', 'clusters' => [], 'total_clusters' => 0]);
    $this->get(route('issue-clusters.export', [$this->cluster, 'html']))
        ->assertOk()
        ->assertSee('No clusters were identified for this analysis.');
});
