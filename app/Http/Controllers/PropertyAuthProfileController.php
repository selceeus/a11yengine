<?php

namespace App\Http\Controllers;

use App\Domain\Scans\ScanConfig;
use App\Enums\ActivityLogEvent;
use App\Enums\ScanAuthType;
use App\Exceptions\ScanProcessException;
use App\Http\Requests\SaveScanAuthProfileRequest;
use App\Models\Property;
use App\Models\ScanAuthProfile;
use App\Services\ActivityLogger;
use App\Services\CrawlerRunner;
use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;

class PropertyAuthProfileController extends Controller
{
    use AuthorizesRequests;

    public function store(
        SaveScanAuthProfileRequest $request,
        Property $property,
    ): RedirectResponse {
        $this->authorize('create', [ScanAuthProfile::class, $property]);

        $validated = $request->validated();
        $profile = DB::transaction(function () use ($property, $validated): ScanAuthProfile {
            $profile = $property->authProfiles()->create([
                'agency_id' => $property->agency_id,
                'name' => $validated['name'],
                'type' => $validated['type'],
                'config' => $this->profileConfig($validated),
                'is_active' => $validated['is_active'],
                'read_only_acknowledged_at' => now(),
            ]);

            if ($profile->is_active) {
                $property->authProfiles()->whereKeyNot($profile->id)->update(['is_active' => false]);
            }

            return $profile;
        });

        ActivityLogger::log(
            ActivityLogEvent::ScanAuthProfileCreated,
            $profile,
            $profile->name,
            ['type' => $profile->type->value, 'is_active' => $profile->is_active],
        );

        return back()->with('status', 'Authentication profile saved.');
    }

    public function update(
        SaveScanAuthProfileRequest $request,
        Property $property,
        int $profile_id,
    ): RedirectResponse {
        $profile = $property->authProfiles()->findOrFail($profile_id);
        $this->authorize('update', $profile);

        $validated = $request->validated();
        DB::transaction(function () use ($property, $profile, $validated): void {
            $profile->update([
                'name' => $validated['name'],
                'type' => $validated['type'],
                'config' => $this->profileConfig($validated, $profile),
                'is_active' => $validated['is_active'],
                'read_only_acknowledged_at' => now(),
            ]);

            if ($profile->is_active) {
                $property->authProfiles()->whereKeyNot($profile->id)->update(['is_active' => false]);
            }
        });

        ActivityLogger::log(
            ActivityLogEvent::ScanAuthProfileUpdated,
            $profile,
            $profile->name,
            ['type' => $profile->type->value, 'is_active' => $profile->is_active],
        );

        return back()->with('status', 'Authentication profile updated.');
    }

    public function destroy(Property $property, int $profile_id): RedirectResponse
    {
        $profile = $property->authProfiles()->findOrFail($profile_id);
        $this->authorize('delete', $profile);

        ActivityLogger::log(
            ActivityLogEvent::ScanAuthProfileDeleted,
            $profile,
            $profile->name,
            ['type' => $profile->type->value],
        );
        $profile->delete();

        return back()->with('status', 'Authentication profile deleted.');
    }

    public function test(
        Property $property,
        int $profile_id,
        CrawlerRunner $crawlerRunner,
    ): RedirectResponse {
        $profile = $property->authProfiles()->findOrFail($profile_id);
        $this->authorize('update', $profile);

        try {
            $result = $crawlerRunner->run(
                $property->base_url,
                60,
                new ScanConfig(maxPages: 1, maxDepth: 0, wcagVersion: $property->defaultScanConfig()->wcagVersion),
                $profile,
            );
        } catch (ScanProcessException $exception) {
            return back()->withErrors(['auth_test' => $exception->getMessage()]);
        }

        $firstPage = $result['pages'][0] ?? null;
        if ($firstPage === null || ($firstPage['error'] ?? false)) {
            $status = $firstPage['httpStatus'] ?? 'no response';

            return back()->withErrors([
                'auth_test' => "The one-page authentication test could not load the property (HTTP {$status}).",
            ]);
        }

        return back()->with('status', 'Authentication succeeded and one page was scanned.');
    }

    /**
     * @param  array<string, mixed>  $validated
     * @return array<string, mixed>
     */
    private function profileConfig(array $validated, ?ScanAuthProfile $profile = null): array
    {
        $existing = $profile?->config ?? [];
        $value = fn (string $key): mixed => filled($validated[$key] ?? null)
            ? $validated[$key]
            : ($existing[$key] ?? null);

        return match (ScanAuthType::from($validated['type'])) {
            ScanAuthType::Basic => [
                'username' => $value('username'),
                'password' => $value('password'),
            ],
            ScanAuthType::Header => [
                'headers' => filled($validated['headers_json'] ?? null)
                    ? json_decode($validated['headers_json'], true, flags: JSON_THROW_ON_ERROR)
                    : ($existing['headers'] ?? []),
            ],
            ScanAuthType::Cookie => [
                'cookies' => filled($validated['cookies_json'] ?? null)
                    ? json_decode($validated['cookies_json'], true, flags: JSON_THROW_ON_ERROR)
                    : ($existing['cookies'] ?? []),
            ],
            ScanAuthType::FormLogin => [
                'login_url' => $value('login_url'),
                'username' => $value('username'),
                'password' => $value('password'),
                'username_selector' => $value('username_selector'),
                'password_selector' => $value('password_selector'),
                'submit_selector' => $value('submit_selector'),
                'success_selector' => $value('success_selector'),
                'success_url_pattern' => $value('success_url_pattern'),
            ],
            ScanAuthType::StorageState => [
                'storage_state' => filled($validated['storage_state_json'] ?? null)
                    ? json_decode($validated['storage_state_json'], true, flags: JSON_THROW_ON_ERROR)
                    : ($existing['storage_state'] ?? []),
            ],
        };
    }
}
