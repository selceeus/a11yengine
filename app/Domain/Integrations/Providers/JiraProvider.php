<?php

namespace App\Domain\Integrations\Providers;

use App\Domain\Integrations\Contracts\ProjectManagementProvider;
use App\Models\Integration;
use App\Models\Issue;
use App\Services\IpSafetyChecker;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use InvalidArgumentException;

class JiraProvider implements ProjectManagementProvider
{
    public function createTask(Integration $integration, Issue $issue): array
    {
        $creds = $integration->credentials;
        $connection = $this->connection($creds);
        $projectKey = $creds['project_key'] ?? null;
        if (! is_string($projectKey) || trim($projectKey) === '') {
            throw new InvalidArgumentException('Jira project configuration is incomplete.');
        }

        $response = $connection['request']
            ->post($connection['base_url'].'/rest/api/3/issue', [
                'fields' => [
                    'project' => ['key' => $projectKey],
                    'summary' => "[A11y] {$issue->rule_key}: {$issue->description}",
                    'issuetype' => ['name' => 'Bug'],
                    'priority' => ['name' => $this->mapSeverity($issue->severity->value)],
                    'description' => [
                        'type' => 'doc',
                        'version' => 1,
                        'content' => [
                            [
                                'type' => 'paragraph',
                                'content' => [
                                    ['type' => 'text', 'text' => "Page: {$issue->page_url}"],
                                ],
                            ],
                            [
                                'type' => 'paragraph',
                                'content' => [
                                    ['type' => 'text', 'text' => "WCAG: {$issue->wcag_criteria}"],
                                ],
                            ],
                            [
                                'type' => 'paragraph',
                                'content' => [
                                    ['type' => 'text', 'text' => "Help: {$issue->help_url}"],
                                ],
                            ],
                        ],
                    ],
                ],
            ]);

        $response->throw();

        $data = $response->json();

        return [
            'id' => $data['key'],
            'url' => $connection['base_url']."/browse/{$data['key']}",
        ];
    }

    public function closeTask(Integration $integration, string $externalId): void
    {
        $creds = $integration->credentials;
        $connection = $this->connection($creds);
        $issuePath = '/rest/api/3/issue/'.rawurlencode($externalId);

        $transitions = $connection['request']
            ->get($connection['base_url'].$issuePath.'/transitions')
            ->throw()
            ->json('transitions', []);

        $doneTransition = collect($transitions)
            ->first(fn (array $t) => str_contains(strtolower($t['name']), 'done')
                || str_contains(strtolower($t['name']), 'close'));

        if ($doneTransition === null) {
            return;
        }

        $connection['request']
            ->post($connection['base_url'].$issuePath.'/transitions', [
                'transition' => ['id' => $doneTransition['id']],
            ])
            ->throw();
    }

    public function verifyWebhook(Integration $integration, Request $request): bool
    {
        $creds = $integration->credentials;
        $secret = $creds['webhook_secret'] ?? null;

        if (empty($secret)) {
            return false;
        }

        $signature = $request->header('X-Hub-Signature', '');
        $expected = 'sha256='.hash_hmac('sha256', $request->getContent(), $secret);

        return hash_equals($expected, $signature);
    }

    public function parseWebhookStatus(Request $request): string
    {
        return $request->input('issue.fields.status.statusCategory.key', '');
    }

    public function parseWebhookExternalId(Request $request): string
    {
        return $request->input('issue.key', '');
    }

    public function testConnection(Integration $integration): array
    {
        $creds = $integration->credentials;

        try {
            $connection = $this->connection($creds);
        } catch (InvalidArgumentException $exception) {
            return ['ok' => false, 'message' => $exception->getMessage()];
        }

        $response = $connection['request']
            ->get($connection['base_url'].'/rest/api/3/myself');

        if ($response->successful()) {
            return ['ok' => true, 'message' => 'Connected to Jira successfully.'];
        }

        return ['ok' => false, 'message' => $response->json('message', 'Connection failed.')];
    }

    /**
     * @param  array<string, mixed>  $credentials
     * @return array{base_url: string, request: PendingRequest}
     */
    private function connection(array $credentials): array
    {
        $rawBaseUrl = $credentials['base_url'] ?? null;
        $email = $credentials['email'] ?? null;
        $apiToken = $credentials['api_token'] ?? null;

        if (! is_string($rawBaseUrl)
            || ! is_string($email)
            || trim($email) === ''
            || ! is_string($apiToken)
            || trim($apiToken) === '') {
            throw new InvalidArgumentException('Jira credentials are incomplete.');
        }

        $baseUrl = rtrim(trim($rawBaseUrl), '/');
        $parts = parse_url($baseUrl);

        $host = is_array($parts) ? strtolower($parts['host'] ?? '') : '';
        $port = is_array($parts) ? ($parts['port'] ?? 443) : null;

        if (! is_array($parts)
            || strtolower($parts['scheme'] ?? '') !== 'https'
            || ! str_ends_with($host, '.atlassian.net')
            || $port !== 443
            || isset($parts['user'])
            || isset($parts['pass'])
            || isset($parts['query'])
            || isset($parts['fragment'])) {
            throw new InvalidArgumentException('Jira base URL must be a public HTTPS URL.');
        }

        $resolution = app(IpSafetyChecker::class)->resolvePublicAddress($baseUrl);
        if ($resolution === null) {
            throw new InvalidArgumentException('Jira base URL must be a public HTTPS URL.');
        }

        $options = ['allow_redirects' => false];
        if (! $resolution['literal']) {
            $address = filter_var($resolution['address'], FILTER_VALIDATE_IP, FILTER_FLAG_IPV6)
                ? "[{$resolution['address']}]"
                : $resolution['address'];
            $options['curl'] = [
                CURLOPT_RESOLVE => [
                    "{$resolution['host']}:{$resolution['port']}:{$address}",
                ],
            ];
        }

        return [
            'base_url' => $baseUrl,
            'request' => Http::timeout(10)
                ->withOptions($options)
                ->withBasicAuth($email, $apiToken),
        ];
    }

    private function mapSeverity(string $severity): string
    {
        return match ($severity) {
            'critical' => 'Highest',
            'serious' => 'High',
            'moderate' => 'Medium',
            default => 'Low',
        };
    }
}
