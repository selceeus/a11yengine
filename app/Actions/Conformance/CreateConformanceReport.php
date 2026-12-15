<?php

namespace App\Actions\Conformance;

use App\Enums\ConformanceReportStatus;
use App\Enums\ConformanceValue;
use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use App\Models\ConformanceReport;
use App\Models\Issue;
use App\Models\Property;
use App\Models\User;
use App\Services\CompletedActivityNotifier;
use Illuminate\Support\Facades\DB;

class CreateConformanceReport
{
    /**
     * @param  array{product_name: string, product_version?: string|null, evaluation_methods: list<string>, evaluation_date: string}  $data
     */
    public function handle(Property $property, User $user, array $data): ConformanceReport
    {
        return DB::transaction(function () use ($property, $user, $data): ConformanceReport {
            $sourceScan = $property->scans()
                ->where('status', 'completed')
                ->latest('created_at')
                ->first();

            $report = ConformanceReport::query()->create([
                'agency_id' => $property->agency_id,
                'organization_id' => $property->organization_id,
                'property_id' => $property->id,
                'source_scan_id' => $sourceScan?->id,
                'created_by' => $user->id,
                'edition' => 'wcag22',
                'product_name' => $data['product_name'],
                'product_version' => $data['product_version'] ?? null,
                'evaluation_methods' => $data['evaluation_methods'],
                'evaluation_date' => $data['evaluation_date'],
                'status' => ConformanceReportStatus::Draft,
            ]);

            $issuesByCriterion = $this->activeIssuesByCriterion($property);

            foreach (config('wcag22_criteria') as $catalogueEntry) {
                $criterionIssues = collect($issuesByCriterion[$catalogueEntry['criterion']] ?? []);
                $severityRequiresNonconformance = $criterionIssues->contains(
                    fn (Issue $issue): bool => in_array(
                        $issue->severity,
                        [IssueSeverity::Critical, IssueSeverity::High],
                        true,
                    ),
                );
                $affectedPageCount = $criterionIssues->pluck('page_url')->filter()->unique()->count();

                $suggestion = $criterionIssues->isEmpty()
                    ? ConformanceValue::NotEvaluated
                    : ($severityRequiresNonconformance || $affectedPageCount > 1
                        ? ConformanceValue::DoesNotSupport
                        : ConformanceValue::PartiallySupports);

                $remarks = $criterionIssues->isEmpty()
                    ? 'No automated issues were mapped to this criterion. This does not establish support; manual evaluation is required.'
                    : sprintf(
                        'Automated checks found %d active issue(s) across %d page(s). This is a draft suggestion and requires human review.',
                        $criterionIssues->count(),
                        $affectedPageCount,
                    );

                $report->criteria()->create([
                    ...$catalogueEntry,
                    'conformance' => $suggestion,
                    'remarks' => $remarks,
                    'auto_suggested' => true,
                    'issue_count' => $criterionIssues->count(),
                    'affected_page_count' => $affectedPageCount,
                ]);
            }

            app(CompletedActivityNotifier::class)->forAgency(
                $report->agency_id,
                'Conformance report created',
                $report->product_name,
            );

            return $report;
        });
    }

    /**
     * @return array<string, list<Issue>>
     */
    private function activeIssuesByCriterion(Property $property): array
    {
        $groupedIssues = [];
        $issues = $property->issues()
            ->whereIn('status', IssueStatus::activeStatusValues())
            ->get(['id', 'page_url', 'severity', 'wcag_criteria']);

        foreach ($issues as $issue) {
            preg_match_all(
                '/(?<!\d)[1-4]\.\d{1,2}\.\d{1,2}(?!\d)/',
                $issue->wcag_criteria ?? '',
                $matches,
            );

            foreach (array_unique($matches[0]) as $criterion) {
                $groupedIssues[$criterion][] = $issue;
            }
        }

        return $groupedIssues;
    }
}
