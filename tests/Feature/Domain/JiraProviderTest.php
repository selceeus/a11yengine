<?php

use App\Domain\Integrations\Providers\JiraProvider;
use App\Enums\IntegrationProvider;
use App\Enums\IssueSeverity;
use App\Models\Integration;
use App\Models\Issue;
use App\Services\IpSafetyChecker;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

beforeEach(function (): void {
    $this->provider = new JiraProvider;
    $this->integration = Integration::factory()->make([
        'provider' => IntegrationProvider::Jira,
        'credentials' => [
            'base_url' => 'https://tenant.atlassian.net',
            'email' => 'jira@example.com',
            'api_token' => 'jira-api-token',
            'project_key' => 'A11Y',
        ],
    ]);
    $this->issue = Issue::factory()->make([
        'rule_key' => 'color-contrast',
        'description' => 'Insufficient color contrast',
        'page_url' => 'https://example.com/page',
        'wcag_criteria' => '1.4.3',
        'help_url' => 'https://dequeuniversity.com/rules/axe/color-contrast',
        'severity' => IssueSeverity::Critical,
    ]);
});

it('creates Jira issues using a pinned public Atlassian Cloud host', function (): void {
    $checker = Mockery::mock(IpSafetyChecker::class);
    $checker->shouldReceive('resolvePublicAddress')
        ->once()
        ->with('https://tenant.atlassian.net')
        ->andReturn([
            'host' => 'tenant.atlassian.net',
            'port' => 443,
            'address' => '93.184.216.34',
            'literal' => false,
        ]);
    app()->instance(IpSafetyChecker::class, $checker);

    Http::fake([
        'tenant.atlassian.net/rest/api/3/issue' => Http::response(['key' => 'A11Y-123'], 201),
    ]);

    $result = $this->provider->createTask($this->integration, $this->issue);

    expect($result)->toBe([
        'id' => 'A11Y-123',
        'url' => 'https://tenant.atlassian.net/browse/A11Y-123',
    ]);
    Http::assertSent(fn (Request $request): bool => $request->method() === 'POST'
        && $request->url() === 'https://tenant.atlassian.net/rest/api/3/issue'
        && $request->hasHeader('Authorization', 'Basic '.base64_encode('jira@example.com:jira-api-token')));
});

it('rejects Jira hosts outside the Atlassian Cloud allowlist', function (): void {
    $this->integration->credentials = [
        ...$this->integration->credentials,
        'base_url' => 'https://attacker.example',
    ];
    Http::fake();

    expect($this->provider->testConnection($this->integration))
        ->toBe(['ok' => false, 'message' => 'Jira base URL must be a public HTTPS URL.']);

    Http::assertNothingSent();
});

it('rejects Jira Cloud URLs that use a nonstandard port', function (): void {
    $this->integration->credentials = [
        ...$this->integration->credentials,
        'base_url' => 'https://tenant.atlassian.net:8443',
    ];
    Http::fake();

    expect($this->provider->testConnection($this->integration)['ok'])->toBeFalse();

    Http::assertNothingSent();
});

it('rejects Jira hosts that resolve to an unsafe address', function (): void {
    $checker = Mockery::mock(IpSafetyChecker::class);
    $checker->shouldReceive('resolvePublicAddress')
        ->once()
        ->with('https://tenant.atlassian.net')
        ->andReturn(null);
    app()->instance(IpSafetyChecker::class, $checker);
    Http::fake();

    expect(fn () => $this->provider->createTask($this->integration, $this->issue))
        ->toThrow(InvalidArgumentException::class, 'Jira base URL must be a public HTTPS URL.');

    Http::assertNothingSent();
});

it('encodes Jira issue IDs when closing tasks', function (): void {
    $checker = Mockery::mock(IpSafetyChecker::class);
    $checker->shouldReceive('resolvePublicAddress')
        ->once()
        ->with('https://tenant.atlassian.net')
        ->andReturn([
            'host' => 'tenant.atlassian.net',
            'port' => 443,
            'address' => '93.184.216.34',
            'literal' => false,
        ]);
    app()->instance(IpSafetyChecker::class, $checker);
    Http::fake([
        'tenant.atlassian.net/rest/api/3/issue/A%2F1/transitions' => Http::sequence()
            ->push(['transitions' => [['id' => '5', 'name' => 'Done']]], 200)
            ->push([], 204),
    ]);

    $this->provider->closeTask($this->integration, 'A/1');

    Http::assertSentCount(2);
});
