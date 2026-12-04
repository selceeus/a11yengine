<?php

namespace Database\Factories;

use App\Enums\ConformanceValue;
use App\Models\ConformanceReport;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\ConformanceReportCriterion>
 */
class ConformanceReportCriterionFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'conformance_report_id' => ConformanceReport::factory(),
            'criterion' => '1.1.1',
            'level' => 'A',
            'title' => 'Non-text Content',
            'conformance' => ConformanceValue::NotEvaluated,
            'remarks' => null,
            'auto_suggested' => true,
            'issue_count' => 0,
            'affected_page_count' => 0,
            'overridden_by' => null,
        ];
    }
}
