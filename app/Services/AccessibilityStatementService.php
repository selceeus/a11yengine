<?php

namespace App\Services;

use App\Enums\AccessibilityStatementConformance;
use App\Enums\ConformanceReportStatus;
use App\Enums\ConformanceValue;
use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use App\Models\AccessibilityStatement;
use App\Models\ConformanceReport;
use App\Models\ConformanceReportCriterion;
use App\Models\Property;

class AccessibilityStatementService
{
    /**
     * @return array{status: string, description: string, evaluation_date: ?string, evaluation_methods: list<string>}
     */
    public function latestAssessment(Property $property): array
    {
        $report = $property->conformanceReports()
            ->withoutGlobalScopes()
            ->where('agency_id', $property->agency_id)
            ->where('edition', 'wcag22')
            ->where('status', ConformanceReportStatus::Published)
            ->with('criteria')
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->first();

        $status = $this->conformance($report);

        return [
            'status' => $status->value,
            'description' => $status->description(),
            'evaluation_date' => $report?->evaluation_date?->toDateString(),
            'evaluation_methods' => $report?->evaluation_methods ?? [],
        ];
    }

    /**
     * @param  array{status: string, description: string, evaluation_date: ?string, evaluation_methods: list<string>}  $assessment
     * @return array<string, mixed>
     */
    public function draft(Property $property, array $assessment): array
    {
        $limitations = $property->issues()
            ->where('agency_id', $property->agency_id)
            ->whereIn('severity', [IssueSeverity::Critical->value, IssueSeverity::High->value])
            ->whereIn('status', IssueStatus::activeStatusValues())
            ->whereNotNull('description')
            ->orderBy('id')
            ->pluck('description')
            ->filter(fn (?string $description): bool => filled($description))
            ->unique()
            ->implode("\n");

        return [
            'commitment' => 'We are committed to making this website accessible to all users.',
            'known_limitations' => $limitations,
            'feedback_email' => '',
            'feedback_url' => '',
            'assessment_approach' => implode("\n", $assessment['evaluation_methods']),
            'assessment_date' => $assessment['evaluation_date'] ?? today()->toDateString(),
        ];
    }

    /**
     * @param  array{status: string, description: string, evaluation_date: ?string, evaluation_methods: list<string>}  $assessment
     * @return array<string, mixed>
     */
    public function present(AccessibilityStatement $statement, Property $property, array $assessment): array
    {
        return [
            'type' => 'statement',
            'property' => ['name' => $property->name, 'base_url' => $property->base_url],
            'commitment' => $statement->commitment,
            'standard' => 'WCAG 2.2 Level AA',
            'conformance_status' => $assessment['status'],
            'conformance_description' => $assessment['description'],
            'acr_evaluation_date' => $assessment['evaluation_date'],
            'known_limitations' => $statement->known_limitations,
            'feedback_email' => $statement->feedback_email,
            'feedback_url' => $statement->feedback_url,
            'assessment_approach' => $statement->assessment_approach,
            'assessment_date' => $statement->assessment_date->toDateString(),
            'updated_at' => $statement->updated_at->toDateString(),
        ];
    }

    private function conformance(?ConformanceReport $report): AccessibilityStatementConformance
    {
        if ($report === null) {
            return AccessibilityStatementConformance::Undetermined;
        }

        $expected = collect(config('wcag22_criteria'))->pluck('criterion');
        $criteria = $report->criteria->whereIn('criterion', $expected);

        if ($expected->isEmpty()
            || $criteria->count() !== $expected->count()
            || $criteria->pluck('criterion')->unique()->count() !== $expected->count()
            || $criteria->contains(fn (ConformanceReportCriterion $criterion): bool => $criterion->auto_suggested
                || $criterion->conformance === ConformanceValue::NotEvaluated)
            || ! $criteria->contains(fn (ConformanceReportCriterion $criterion): bool => $criterion->conformance !== ConformanceValue::NotApplicable)
        ) {
            return AccessibilityStatementConformance::Undetermined;
        }

        if ($criteria->contains(fn (ConformanceReportCriterion $criterion): bool => in_array(
            $criterion->conformance,
            [ConformanceValue::PartiallySupports, ConformanceValue::DoesNotSupport],
            true,
        ))) {
            return AccessibilityStatementConformance::NotFullyConformant;
        }

        return AccessibilityStatementConformance::FullyConformant;
    }
}
