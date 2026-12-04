<?php

namespace App\Policies;

use App\Models\Property;
use App\Models\ScanAuthProfile;
use App\Models\User;

class ScanAuthProfilePolicy
{
    public function create(User $user, Property $property): bool
    {
        return $user->canManageProperty($property->id);
    }

    public function update(User $user, ScanAuthProfile $scanAuthProfile): bool
    {
        return $user->canManageProperty($scanAuthProfile->property_id);
    }

    public function delete(User $user, ScanAuthProfile $scanAuthProfile): bool
    {
        return $user->canManageProperty($scanAuthProfile->property_id);
    }
}
