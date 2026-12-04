<?php

namespace App\Policies;

use App\Models\ConformanceReport;
use App\Models\Property;
use App\Models\User;

class ConformanceReportPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, ConformanceReport $report): bool
    {
        return $user->isSuperUser() || $user->agency_id === $report->agency_id;
    }

    public function create(User $user, Property $property): bool
    {
        return $user->canManageProperty($property->id);
    }

    public function update(User $user, ConformanceReport $report): bool
    {
        return $report->status === \App\Enums\ConformanceReportStatus::Draft
            && $user->canManageProperty($report->property_id);
    }

    public function publish(User $user, ConformanceReport $report): bool
    {
        return $this->update($user, $report);
    }
}
