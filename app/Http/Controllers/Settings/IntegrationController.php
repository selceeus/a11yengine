<?php

namespace App\Http\Controllers\Settings;

use App\Domain\Integrations\Actions\DeleteWrikeWebhook;
use App\Domain\Integrations\Actions\RegisterWrikeWebhook;
use App\Domain\Integrations\IntegrationProviderRegistry;
use App\Enums\ActivityLogEvent;
use App\Enums\IntegrationProvider;
use App\Enums\IntegrationStatus;
use App\Http\Controllers\Controller;
use App\Models\Integration;
use App\Rules\NotPrivateUrl;
use App\Services\ActivityLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class IntegrationController extends Controller
{
    public function index(): Response
    {
        $integrations = Integration::query()
            ->with('property:id,name')
            ->latest()
            ->get()
            ->map(fn (Integration $integration) => [
                'id' => $integration->id,
                'provider' => $integration->provider->value,
                'provider_label' => $integration->provider->label(),
                'name' => $integration->name,
                'status' => $integration->status->value,
                'status_label' => $integration->status->label(),
                'error_message' => $integration->error_message,
                'last_synced_at' => $integration->last_synced_at?->toIso8601String(),
                'property' => $integration->property ? [
                    'id' => $integration->property->id,
                    'name' => $integration->property->name,
                ] : null,
            ]);

        $allProviders = collect(IntegrationProvider::cases())->map(fn (IntegrationProvider $provider) => [
            'value' => $provider->value,
            'label' => $provider->label(),
            'is_implemented' => $provider->isImplemented(),
            'credential_fields' => $provider->credentialFields(),
            'supports_webhooks' => $provider->supportsWebhooks(),
        ]);

        return Inertia::render('settings/integrations', [
            'integrations' => $integrations,
            'providers' => $allProviders,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $request->validate([
            'provider' => ['required', 'string'],
            'name' => ['required', 'string', 'max:255'],
            'credentials' => ['required', 'array'],
            'credentials.base_url' => [
                'required_if:provider,jira',
                'nullable',
                'string',
                'url',
                'starts_with:https://',
                'max:2048',
                new NotPrivateUrl,
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if (! is_string($value)) {
                        return;
                    }

                    $parts = parse_url($value);
                    $host = is_array($parts) ? strtolower($parts['host'] ?? '') : '';
                    $port = is_array($parts) ? ($parts['port'] ?? 443) : null;
                    if (! is_array($parts)
                        || ! str_ends_with($host, '.atlassian.net')
                        || $port !== 443
                        || isset($parts['user'])
                        || isset($parts['pass'])
                        || isset($parts['query'])
                        || isset($parts['fragment'])) {
                        $fail('The Jira base URL must use a valid Atlassian Cloud hostname.');
                    }
                },
            ],
            'credentials.email' => ['required_if:provider,jira', 'nullable', 'email'],
            'credentials.api_token' => ['required_if:provider,jira', 'nullable', 'string'],
            'credentials.project_key' => ['required_if:provider,jira', 'nullable', 'string'],
            'property_id' => ['nullable', 'integer', \Illuminate\Validation\Rule::exists('properties', 'id')->where('agency_id', currentAgency()->id)],
        ]);

        $provider = IntegrationProvider::from($request->input('provider'));

        $allowedKeys = collect($provider->credentialFields())->pluck('key')->all();
        $credentials = collect($request->input('credentials', []))
            ->only($allowedKeys)
            ->all();

        $agency = currentAgency();

        abort_unless($request->user()->canManageAgency($agency->id), 403);

        $integration = Integration::create([
            'agency_id' => $agency->id,
            'property_id' => $request->input('property_id'),
            'provider' => $provider,
            'name' => $request->input('name'),
            'credentials' => $credentials,
            'status' => IntegrationStatus::Active,
        ]);

        if ($provider === IntegrationProvider::Wrike) {
            (new RegisterWrikeWebhook)($integration);
        }

        ActivityLogger::log(
            ActivityLogEvent::IntegrationConnected,
            $integration,
            $integration->name,
            ['provider' => $provider->value],
        );

        return redirect()->route('integrations.index');
    }

    public function destroy(Integration $integration): RedirectResponse
    {
        abort_unless(request()->user()->canManageAgency($integration->agency_id), 403);

        if ($integration->provider === IntegrationProvider::Wrike) {
            try {
                (new DeleteWrikeWebhook)($integration);
            } catch (\Throwable) {
                // Best-effort: do not block deletion if Wrike API is unreachable.
            }
        }

        ActivityLogger::log(
            ActivityLogEvent::IntegrationDisconnected,
            $integration,
            $integration->name,
            ['provider' => $integration->provider->value],
        );
        $integration->delete();

        return redirect()->route('integrations.index');
    }

    public function show(Integration $integration): Response
    {
        $integration->load('property:id,name');

        return Inertia::render('settings/integration-show', [
            'integration' => [
                'id' => $integration->id,
                'provider' => $integration->provider->value,
                'provider_label' => $integration->provider->label(),
                'name' => $integration->name,
                'status' => $integration->status->value,
                'status_label' => $integration->status->label(),
                'error_message' => $integration->error_message,
                'last_synced_at' => $integration->last_synced_at?->toIso8601String(),
                'property' => $integration->property ? [
                    'id' => $integration->property->id,
                    'name' => $integration->property->name,
                ] : null,
            ],
        ]);
    }

    public function test(Integration $integration): JsonResponse
    {
        abort_unless(request()->user()->canManageAgency($integration->agency_id), 403);

        $provider = IntegrationProviderRegistry::make($integration->provider);

        $result = $provider->testConnection($integration);

        if (! ($result['ok'] ?? false)) {
            ActivityLogger::log(
                ActivityLogEvent::IntegrationTestFailed,
                $integration,
                $integration->name,
                ['provider' => $integration->provider->value],
            );
        }

        return response()->json($result);
    }
}
