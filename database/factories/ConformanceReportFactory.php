<?php

namespace Database\Factories;

use App\Enums\ConformanceReportStatus;
use App\Models\Agency;
use App\Models\Organization;
use App\Models\Property;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\ConformanceReport>
 */
class ConformanceReportFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $agency = Agency::factory();
        $organization = Organization::factory()->state(fn (array $attributes) => [
            'agency_id' => $attributes['agency_id'],
        ]);
        $property = Property::factory()->state(fn (array $attributes) => [
            'agency_id' => $attributes['agency_id'],
            'organization_id' => $attributes['organization_id'],
        ]);

        return [
            'agency_id' => $agency,
            'organization_id' => $organization,
            'property_id' => $property,
            'created_by' => User::factory()->state(fn (array $attributes) => [
                'agency_id' => $attributes['agency_id'],
            ]),
            'edition' => 'wcag22',
            'product_name' => fake()->company(),
            'product_version' => '1.0',
            'evaluation_methods' => ['Automated accessibility testing', 'Manual review'],
            'evaluation_date' => fake()->date(),
            'status' => ConformanceReportStatus::Draft,
            'published_at' => null,
        ];
    }
}
