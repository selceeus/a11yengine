<?php

namespace Database\Factories;

use App\Models\Agency;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\SharedLink>
 */
class SharedLinkFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'agency_id' => Agency::factory(),
            'shareable_type' => 'audit',
            'shareable_id' => 1,
            'token_hash' => hash('sha256', Str::random(64)),
            'expires_at' => now()->addDays(30)->endOfDay(),
            'revoked_at' => null,
            'password_hash' => null,
            'created_by' => User::factory(),
            'max_views' => null,
            'view_count' => 0,
            'last_viewed_at' => null,
        ];
    }
}
