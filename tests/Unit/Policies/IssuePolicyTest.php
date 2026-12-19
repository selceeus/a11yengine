<?php

use App\Enums\UserRole as UserRoleEnum;
use App\Models\Agency;
use App\Models\Issue;
use App\Models\Organization;
use App\Models\Property;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(Tests\TestCase::class, RefreshDatabase::class);

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();
    $this->otherAgency = Agency::factory()->create();
    $this->organization = Organization::factory()->create(['agency_id' => $this->agency->id]);
    $this->property = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
    ]);
    $this->issue = Issue::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $this->property->id,
    ]);
});

// ─── viewAny ─────────────────────────────────────────────────────────────────

it('allows any authenticated user to view the issues list', function (): void {
    $user = User::factory()->create(['agency_id' => $this->agency->id]);
    expect($user->can('viewAny', Issue::class))->toBeTrue();
});

// ─── view ────────────────────────────────────────────────────────────────────

it('allows an agency admin to view an issue belonging to their agency', function (): void {
    $user = User::factory()->withRole(UserRoleEnum::AgencyAdmin, agencyId: $this->agency->id)->create(['agency_id' => $this->agency->id]);
    expect($user->can('view', $this->issue))->toBeTrue();
});

it('denies a property admin from viewing an issue for another property', function (): void {
    $otherProperty = Property::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
    ]);
    $otherIssue = Issue::factory()->create([
        'agency_id' => $this->agency->id,
        'organization_id' => $this->organization->id,
        'property_id' => $otherProperty->id,
    ]);
    $user = User::factory()->withRole(UserRoleEnum::PropAdmin, propertyId: $this->property->id)->create(['agency_id' => $this->agency->id]);

    expect($user->can('view', $this->issue))->toBeTrue()
        ->and($user->can('view', $otherIssue))->toBeFalse();
});

it('denies a user from viewing an issue belonging to another agency', function (): void {
    $user = User::factory()->create(['agency_id' => $this->otherAgency->id]);
    expect($user->can('view', $this->issue))->toBeFalse();
});

// ─── update ──────────────────────────────────────────────────────────────────

it('allows an editor to update an issue belonging to their property', function (): void {
    $user = User::factory()->withRole(UserRoleEnum::Editor, propertyId: $this->property->id)->create(['agency_id' => $this->agency->id]);
    expect($user->can('update', $this->issue))->toBeTrue();
});

it('denies a viewer from updating an issue', function (): void {
    $user = User::factory()->create(['agency_id' => $this->agency->id]);
    expect($user->can('update', $this->issue))->toBeFalse();
});

it('denies a user from updating an issue belonging to another agency', function (): void {
    $otherProperty = Property::factory()->create(['agency_id' => $this->otherAgency->id]);
    $user = User::factory()->withRole(UserRoleEnum::Editor, propertyId: $otherProperty->id)->create(['agency_id' => $this->otherAgency->id]);
    expect($user->can('update', $this->issue))->toBeFalse();
});

// ─── delete ──────────────────────────────────────────────────────────────────

it('allows a property admin to delete an issue belonging to their property', function (): void {
    $user = User::factory()->withRole(UserRoleEnum::PropAdmin, propertyId: $this->property->id)->create(['agency_id' => $this->agency->id]);
    expect($user->can('delete', $this->issue))->toBeTrue();
});

it('denies an editor from deleting an issue', function (): void {
    $user = User::factory()->withRole(UserRoleEnum::Editor, propertyId: $this->property->id)->create(['agency_id' => $this->agency->id]);
    expect($user->can('delete', $this->issue))->toBeFalse();
});

it('denies a user from deleting an issue belonging to another agency', function (): void {
    $otherProperty = Property::factory()->create(['agency_id' => $this->otherAgency->id]);
    $user = User::factory()->withRole(UserRoleEnum::PropAdmin, propertyId: $otherProperty->id)->create(['agency_id' => $this->otherAgency->id]);
    expect($user->can('delete', $this->issue))->toBeFalse();
});
