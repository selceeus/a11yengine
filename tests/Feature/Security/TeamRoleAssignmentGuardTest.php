<?php

use App\Domain\Agency\CreateTeamMember;
use App\Enums\UserRole;
use App\Models\Agency;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;

uses(RefreshDatabase::class);

beforeEach(function (): void {
    $this->agency = Agency::factory()->create();

    $this->admin = User::factory()
        ->withRole(UserRole::AgencyAdmin, agencyId: $this->agency->id)
        ->create(['agency_id' => $this->agency->id]);

    $this->member = User::factory()
        ->withRole(UserRole::Editor, agencyId: $this->agency->id)
        ->create(['agency_id' => $this->agency->id]);
});

describe('PATCH team.members.role', function (): void {
    it('rejects assigning the SuperUser role', function (): void {
        $this->actingAs($this->admin)
            ->patch(route('team.members.role', $this->member), [
                'role' => UserRole::SuperUser->value,
            ])
            ->assertSessionHasErrors('role');
    });

    it('accepts assigning a valid role', function (): void {
        $this->actingAs($this->admin)
            ->patch(route('team.members.role', $this->member), [
                'role' => UserRole::Viewer->value,
            ])
            ->assertRedirect();
    });
});

describe('POST team.members.store', function (): void {
    it('rejects assigning the SuperUser role', function (): void {
        $this->actingAs($this->admin)
            ->post(route('team.members.store'), [
                'name' => 'Privileged User',
                'email' => 'privileged@example.com',
                'password' => 'Password1!',
                'password_confirmation' => 'Password1!',
                'role' => UserRole::SuperUser->value,
            ])
            ->assertSessionHasErrors('role');

        $this->assertDatabaseMissing('users', ['email' => 'privileged@example.com']);
    });

    it('rejects the SuperUser role at the creation action boundary', function (): void {
        expect(fn () => app(CreateTeamMember::class)->handle(
            $this->agency,
            'Privileged User',
            'privileged@example.com',
            'Password1!',
            UserRole::SuperUser,
        ))->toThrow(ValidationException::class);

        $this->assertDatabaseMissing('users', ['email' => 'privileged@example.com']);
    });
});
