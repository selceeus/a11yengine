<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use App\Enums\UserRole as UserRoleEnum;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Fortify\TwoFactorAuthenticatable;

class User extends Authenticatable
{
    /** @use HasFactory<\Database\Factories\UserFactory> */
    use HasFactory, Notifiable, TwoFactorAuthenticatable;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'agency_id',
        'name',
        'email',
        'avatar_path',
        'password',
        'must_change_password',
    ];

    public function getAvatarAttribute(): ?string
    {
        return $this->avatar_path
            ? '/storage/'.$this->avatar_path
            : null;
    }

    public function agency(): BelongsTo
    {
        return $this->belongsTo(Agency::class);
    }

    public function roles(): HasMany
    {
        return $this->hasMany(UserRole::class);
    }

    public function hasRole(string|UserRoleEnum $role, ?int $scopeId = null): bool
    {
        $roleValue = $role instanceof UserRoleEnum ? $role->value : $role;

        return $this->roles()
            ->where('role', $roleValue)
            ->when($scopeId !== null, fn ($q) => $q->where(function ($q) use ($scopeId) {
                $q->where('agency_id', $scopeId)
                    ->orWhere('organization_id', $scopeId)
                    ->orWhere('property_id', $scopeId);
            }))
            ->exists();
    }

    public function isSuperUser(): bool
    {
        return $this->roles()->where('role', UserRoleEnum::SuperUser->value)->exists();
    }

    public function canManageAgency(int $agencyId): bool
    {
        return $this->isSuperUser()
            || $this->roles()
                ->where('role', UserRoleEnum::AgencyAdmin->value)
                ->where('agency_id', $agencyId)
                ->exists();
    }

    public function canViewOrg(int $orgId): bool
    {
        if ($this->isSuperUser()) {
            return true;
        }

        $organization = Organization::withoutGlobalScopes()->where('id', $orgId)->first(['agency_id']);
        if ($organization === null) {
            return false;
        }

        if ($this->canManageAgency($organization->agency_id)) {
            return true;
        }

        if ($this->roles()->where('role', UserRoleEnum::OrgAdmin->value)->where('organization_id', $orgId)->exists()) {
            return true;
        }

        if ($this->roles()
            ->whereIn('role', [UserRoleEnum::Editor->value, UserRoleEnum::Viewer->value])
            ->where(function ($query) use ($orgId, $organization): void {
                $query->where('organization_id', $orgId)
                    ->orWhere('agency_id', $organization->agency_id);
            })
            ->exists()) {
            return true;
        }

        return $this->roles()
            ->whereIn('role', [UserRoleEnum::PropAdmin->value, UserRoleEnum::Editor->value, UserRoleEnum::Viewer->value])
            ->whereNotNull('property_id')
            ->whereIn('property_id', Property::withoutGlobalScopes()
                ->where('organization_id', $orgId)
                ->pluck('id'))
            ->exists();
    }

    public function canViewProperty(int $propertyId): bool
    {
        if ($this->isSuperUser()) {
            return true;
        }

        $property = Property::withoutGlobalScopes()
            ->where('id', $propertyId)
            ->first(['organization_id', 'agency_id']);

        if ($property === null) {
            return false;
        }

        if ($this->canManageAgency($property->agency_id)) {
            return true;
        }

        if ($this->roles()->where('role', UserRoleEnum::OrgAdmin->value)->where('organization_id', $property->organization_id)->exists()) {
            return true;
        }

        if ($this->roles()
            ->whereIn('role', [
                UserRoleEnum::PropAdmin->value,
                UserRoleEnum::Editor->value,
                UserRoleEnum::Viewer->value,
            ])
            ->where('property_id', $propertyId)
            ->exists()) {
            return true;
        }

        return $this->roles()
            ->whereIn('role', [UserRoleEnum::Editor->value, UserRoleEnum::Viewer->value])
            ->where(function ($query) use ($property): void {
                $query->where('organization_id', $property->organization_id)
                    ->orWhere('agency_id', $property->agency_id);
            })
            ->exists();
    }

    /**
     * @return array<int>|null Null means the user may view every property in the agency.
     */
    public function accessiblePropertyIds(): ?array
    {
        if ($this->isSuperUser()) {
            return null;
        }

        if ($this->roles()
            ->where('role', UserRoleEnum::AgencyAdmin->value)
            ->where('agency_id', $this->agency_id)
            ->exists()) {
            return null;
        }

        $ids = Property::withoutGlobalScopes()
            ->where('agency_id', $this->agency_id)
            ->where(function ($query): void {
                $organizationIds = $this->roles()
                    ->whereIn('role', [UserRoleEnum::OrgAdmin->value, UserRoleEnum::Editor->value, UserRoleEnum::Viewer->value])
                    ->whereNotNull('organization_id')
                    ->pluck('organization_id');

                $propertyIds = $this->roles()
                    ->whereIn('role', [UserRoleEnum::PropAdmin->value, UserRoleEnum::Editor->value, UserRoleEnum::Viewer->value])
                    ->whereNotNull('property_id')
                    ->pluck('property_id');

                $agencyScoped = $this->roles()
                    ->whereIn('role', [UserRoleEnum::Editor->value, UserRoleEnum::Viewer->value])
                    ->where('agency_id', $this->agency_id)
                    ->exists();

                if ($agencyScoped) {
                    $query->whereRaw('1 = 1');

                    return;
                }

                $query->whereIn('organization_id', $organizationIds)
                    ->orWhereIn('id', $propertyIds);
            })
            ->pluck('id')
            ->all();

        return array_values(array_unique($ids));
    }

    public function canManageOrg(int $orgId): bool
    {
        if ($this->isSuperUser()) {
            return true;
        }

        if ($this->roles()->where('role', UserRoleEnum::OrgAdmin->value)->where('organization_id', $orgId)->exists()) {
            return true;
        }

        $agencyId = Organization::withoutGlobalScopes()->where('id', $orgId)->value('agency_id');

        return $agencyId !== null && $this->canManageAgency($agencyId);
    }

    public function canManageProperty(int $propertyId): bool
    {
        if ($this->isSuperUser()) {
            return true;
        }

        if ($this->roles()->where('role', UserRoleEnum::PropAdmin->value)->where('property_id', $propertyId)->exists()) {
            return true;
        }

        $orgId = Property::withoutGlobalScopes()->where('id', $propertyId)->value('organization_id');

        return $orgId !== null && $this->canManageOrg($orgId);
    }

    public function canEditProperty(int $propertyId): bool
    {
        if ($this->canManageProperty($propertyId)) {
            return true;
        }

        if ($this->roles()->where('role', UserRoleEnum::Editor->value)->where('property_id', $propertyId)->exists()) {
            return true;
        }

        $property = Property::withoutGlobalScopes()->where('id', $propertyId)->first(['organization_id', 'agency_id']);

        if ($property === null) {
            return false;
        }

        if ($this->roles()->where('role', UserRoleEnum::Editor->value)->where('organization_id', $property->organization_id)->exists()) {
            return true;
        }

        return $this->roles()->where('role', UserRoleEnum::Editor->value)->where('agency_id', $property->agency_id)->exists();
    }

    public function canEditOrg(int $orgId): bool
    {
        if ($this->canManageOrg($orgId)) {
            return true;
        }

        if ($this->roles()->where('role', UserRoleEnum::Editor->value)->where('organization_id', $orgId)->exists()) {
            return true;
        }

        $agencyId = Organization::withoutGlobalScopes()->where('id', $orgId)->value('agency_id');

        return $agencyId !== null
            && $this->roles()->where('role', UserRoleEnum::Editor->value)->where('agency_id', $agencyId)->exists();
    }

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'two_factor_secret',
        'two_factor_recovery_codes',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'two_factor_confirmed_at' => 'datetime',
            'must_change_password' => 'boolean',
        ];
    }
}
