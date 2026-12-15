<?php

namespace App\Services;

use App\Models\User;
use App\Notifications\ActivityCompletedNotification;
use Illuminate\Support\Facades\DB;

class CompletedActivityNotifier
{
    public function forAgency(int $agencyId, string $title, string $description): void
    {
        DB::transaction(function () use ($agencyId, $title, $description): void {
            User::query()->where('agency_id', $agencyId)->each(
                fn (User $user) => $user->notify(new ActivityCompletedNotification($title, $description)),
            );
        });
    }
}
