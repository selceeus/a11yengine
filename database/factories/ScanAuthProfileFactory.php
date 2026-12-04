<?php

namespace Database\Factories;

use App\Enums\ScanAuthType;
use App\Models\Property;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\ScanAuthProfile>
 */
class ScanAuthProfileFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'property_id' => Property::factory(),
            'agency_id' => fn (array $attributes) => Property::withoutGlobalScopes()
                ->whereKey($attributes['property_id'])
                ->value('agency_id'),
            'name' => fake()->words(2, true),
            'type' => ScanAuthType::Basic,
            'config' => [
                'username' => 'scanner@example.test',
                'password' => 'factory-only-password',
            ],
            'is_active' => true,
            'read_only_acknowledged_at' => now(),
        ];
    }
}
