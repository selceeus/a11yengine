<?php

namespace Database\Factories;

use App\Models\Property;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\AccessibilityStatement>
 */
class AccessibilityStatementFactory extends Factory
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
                ->findOrFail($attributes['property_id'])->agency_id,
            'commitment' => 'We are committed to making this website accessible.',
            'known_limitations' => null,
            'feedback_email' => fake()->safeEmail(),
            'feedback_url' => null,
            'assessment_approach' => 'Automated and manual accessibility testing.',
            'assessment_date' => today()->toDateString(),
        ];
    }
}
