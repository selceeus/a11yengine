<?php

use App\Enums\ActivityLogEvent;
use App\Enums\ScanAuthType;
use App\Enums\UserRole as UserRoleEnum;
use App\Models\ActivityLog;
use App\Models\Agency;
use App\Models\Organization;
use App\Models\Property;
use App\Models\ScanAuthProfile;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()
        ->for($this->agency)
        ->for($this->organization)
        ->create(['base_url' => 'https://example.com']);

    $user = User::factory()
        ->withRole(UserRoleEnum::PropAdmin, propertyId: $this->property->id)
        ->create(['agency_id' => $this->agency->id]);
    $this->actingAs($user);
});

function basicAuthProfilePayload(string $password = 'top-secret-password'): array
{
    return [
        'name' => 'Checkout login',
        'type' => ScanAuthType::Basic->value,
        'is_active' => true,
        'read_only_acknowledged' => true,
        'username' => 'scanner@example.test',
        'password' => $password,
    ];
}

it('stores authentication profiles encrypted and excludes credentials from page props and activity logs', function (): void {
    $password = 'top-secret-password';

    $this->post(route('properties.auth-profiles.store', $this->property), basicAuthProfilePayload($password))
        ->assertRedirect()
        ->assertSessionHas('status');

    $profile = ScanAuthProfile::query()->firstOrFail();
    $storedConfig = DB::table('scan_auth_profiles')->where('id', $profile->id)->value('config');
    expect($storedConfig)->not->toContain($password)
        ->and($profile->config['password'])->toBe($password);

    $response = $this->get(route('properties.edit', $this->property))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('properties/edit')
            ->has('authProfiles', 1)
            ->where('authProfiles.0.name', 'Checkout login'));
    expect($response->getContent())->not->toContain($password);

    $activity = ActivityLog::query()
        ->where('event', ActivityLogEvent::ScanAuthProfileCreated->value)
        ->firstOrFail();
    expect(json_encode($activity->metadata))->not->toContain($password);
});

it('limits authentication profile management to property admins and higher', function (): void {
    $editor = User::factory()
        ->withRole(UserRoleEnum::Editor, propertyId: $this->property->id)
        ->create(['agency_id' => $this->agency->id]);
    $this->actingAs($editor);

    $this->post(route('properties.auth-profiles.store', $this->property), basicAuthProfilePayload())
        ->assertForbidden();

    expect(ScanAuthProfile::query()->count())->toBe(0);
});

it('does not flash invalid authentication JSON back into the session', function (): void {
    $payload = basicAuthProfilePayload();
    $payload['type'] = ScanAuthType::Header->value;
    $payload['headers_json'] = json_encode(['Authorization' => 'Bearer top-secret-token']);

    $this->post(route('properties.auth-profiles.store', $this->property), $payload)
        ->assertSessionHasErrors('headers_json');

    expect(session()->get('_old_input', []))->not->toHaveKey('headers_json')
        ->and(session()->get('_old_input', []))->not->toHaveKey('password');
});

it('preserves stored credentials when updating a profile with blank secret fields', function (): void {
    $password = 'stored-secret';
    $profile = ScanAuthProfile::factory()
        ->for($this->property)
        ->create([
            'agency_id' => $this->agency->id,
            'type' => ScanAuthType::Basic,
            'config' => ['username' => 'scanner@example.test', 'password' => $password],
        ]);
    $payload = basicAuthProfilePayload('');
    $payload['username'] = '';

    $this->patch(route('properties.auth-profiles.update', [$this->property, $profile->id]), $payload)
        ->assertRedirect()
        ->assertSessionHas('status');

    expect($profile->fresh()->config['username'])->toBe('scanner@example.test')
        ->and($profile->fresh()->config['password'])->toBe($password);
});

it('allows property admins to delete authentication profiles', function (): void {
    $profile = ScanAuthProfile::factory()
        ->for($this->property)
        ->create(['agency_id' => $this->agency->id]);

    $this->delete(route('properties.auth-profiles.destroy', [$this->property, $profile->id]))
        ->assertRedirect()
        ->assertSessionHas('status', 'Authentication profile deleted.');

    expect($profile->fresh())->toBeNull()
        ->and(ActivityLog::query()->where('event', ActivityLogEvent::ScanAuthProfileDeleted->value)->exists())->toBeTrue();
});

it('tests authentication with a one-page scan and sends credentials only through stdin', function (): void {
    $password = 'test-login-secret';
    $profile = ScanAuthProfile::factory()
        ->for($this->property)
        ->create([
            'agency_id' => $this->agency->id,
            'type' => ScanAuthType::Basic,
            'config' => ['username' => 'scanner@example.test', 'password' => $password],
        ]);
    Process::fake([
        '*' => Process::result(json_encode([
            'pages' => [['url' => $this->property->base_url, 'violations' => []]],
            'pdfs' => [],
        ])),
    ]);

    $this->post(route('properties.auth-profiles.test', [$this->property, $profile->id]))
        ->assertRedirect()
        ->assertSessionHas('status', 'Authentication succeeded and one page was scanned.');

    Process::assertRan(function ($process) use ($password): bool {
        $command = implode(' ', (array) $process->command);
        $input = json_decode($process->input, true);

        return in_array('--auth-stdin', $process->command, true)
            && in_array('1', $process->command, true)
            && ! str_contains($command, $password)
            && ($input['config']['password'] ?? null) === $password;
    });
});
