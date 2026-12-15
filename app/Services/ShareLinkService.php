<?php

namespace App\Services;

use App\Domain\Audits\GatherAuditContext;
use App\Enums\ShareableReportType;
use App\Models\AccessibilityStatement;
use App\Models\Agency;
use App\Models\Audit;
use App\Models\ConformanceReport;
use App\Models\ConformanceReportCriterion;
use App\Models\GovernanceReport;
use App\Models\Property;
use App\Models\SharedLink;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Arr;

class ShareLinkService
{
    public function __construct(
        private readonly AccessibilityStatementService $statements,
        private readonly GatherAuditContext $auditContext,
    ) {}

    public function findForManagement(User $user, ShareableReportType $type, int $reportId): Model
    {
        $model = $type->modelClass();
        $report = $model::withoutGlobalScopes()->findOrFail($reportId);

        abort_unless($user->isSuperUser() || $report->agency_id === $user->agency_id, 404);
        abort_unless($type->canManage($user, $report), 403);

        return $report;
    }

    public function canManage(User $user, ShareableReportType $type, Model $report): bool
    {
        return $type->canManage($user, $report);
    }

    /**
     * @return list<array{id: int, created_at: string, expires_at: ?string, revoked_at: ?string, is_active: bool, has_password: bool, view_count: int, max_views: ?int}>
     */
    public function managerLinks(ShareableReportType $type, Model $report): array
    {
        return SharedLink::query()
            ->where('agency_id', $report->agency_id)
            ->where('shareable_type', $type->value)
            ->where('shareable_id', $report->getKey())
            ->latest()
            ->get()
            ->map(fn (SharedLink $link): array => [
                'id' => $link->id,
                'created_at' => $link->created_at->toIso8601String(),
                'expires_at' => $link->expires_at?->toIso8601String(),
                'revoked_at' => $link->revoked_at?->toIso8601String(),
                'is_active' => $link->revoked_at === null
                    && ($link->expires_at === null || $link->expires_at->isFuture())
                    && ($link->max_views === null || $link->view_count < $link->max_views),
                'has_password' => $link->password_hash !== null,
                'view_count' => $link->view_count,
                'max_views' => $link->max_views,
            ])
            ->all();
    }

    /**
     * @return array<string, mixed>
     */
    public function publicReport(SharedLink $link): array
    {
        $type = ShareableReportType::fromValue($link->shareable_type);
        abort_if($type === null, 404);

        $model = $type->modelClass();
        $report = $model::withoutGlobalScopes()
            ->where('agency_id', $link->agency_id)
            ->findOrFail($link->shareable_id);

        abort_unless($type->isReady($report), 404);

        $property = $report->property_id === null
            ? null
            : Property::withoutGlobalScopes()
                ->where('agency_id', $report->agency_id)
                ->find($report->property_id);

        $propertyData = $property === null ? null : [
            'name' => $property->name,
            'base_url' => $property->base_url,
        ];

        return match ($type) {
            ShareableReportType::Audit => $this->audit($report, $propertyData),
            ShareableReportType::Governance => $this->governance($report, $propertyData),
            ShareableReportType::Conformance => $this->conformance($report, $propertyData),
            ShareableReportType::Statement => $this->statement($report, $property),
        };
    }

    /**
     * @return array<string, mixed>
     */
    private function statement(Model $report, ?Property $property): array
    {
        abort_unless($report instanceof AccessibilityStatement && $property !== null, 404);

        return $this->statements->present($report, $property, $this->statements->latestAssessment($property));
    }

    /**
     * @param  array{name: string, base_url: string}|null  $property
     * @return array<string, mixed>
     */
    private function audit(Model $report, ?array $property): array
    {
        abort_unless($report instanceof Audit, 404);

        $scanStatistics = $this->auditContext->findingStatisticsByScan(
            $report->property_id,
            $report->source_scan_ids ?? [],
        );

        return [
            'type' => 'audit',
            'title' => $report->title,
            'generated_at' => $report->generated_at?->toIso8601String(),
            'executive_summary' => $report->executive_summary,
            'compliance_status' => Arr::only($report->compliance_status ?? [], ['wcag_a', 'wcag_aa', 'wcag_aaa']),
            'scan_statistics' => $scanStatistics,
            'screen_reader_statistics' => $this->auditContext->screenReaderStatisticsByScan(
                $report->property_id,
                $report->source_scan_ids ?? [],
            ),
            'pdf_statistics' => $this->auditContext->pdfStatisticsByScan(
                $report->property_id,
                $report->source_scan_ids ?? [],
            ),
            'top_risks' => $this->onlyRecords($report->top_risks, [
                'title', 'severity', 'wcag_criteria', 'impact', 'occurrences', 'count',
            ]),
            'issue_details' => $this->onlyRecords($report->issue_details, [
                'title', 'severity', 'wcag_criteria', 'description', 'affected_pages', 'remediation_hint',
            ]),
            'remediations' => $this->onlyRecords($report->remediations, [
                'priority', 'title', 'description', 'steps', 'code_example',
            ]),
            'legal_precedents' => $this->onlyRecords($report->legal_precedents, [
                'case_name', 'year', 'outcome', 'relevance',
            ]),
            'property' => $property,
        ];
    }

    /**
     * @param  array{name: string, base_url: string}|null  $property
     * @return array<string, mixed>
     */
    private function governance(Model $report, ?array $property): array
    {
        abort_unless($report instanceof GovernanceReport, 404);

        $agency = Agency::withoutGlobalScopes()->find($report->agency_id);

        return [
            'type' => 'governance',
            'report_scope' => $report->report_scope,
            'period_from' => $report->period_from->toDateString(),
            'period_to' => $report->period_to->toDateString(),
            'generated_at' => $report->generated_at?->toIso8601String(),
            'executive_narrative' => $report->executive_narrative,
            'summary_cards' => $this->onlyRecords($report->summary_cards, ['title', 'value', 'delta', 'trend', 'unit']),
            'risk_trend' => $this->onlyRecords($report->risk_trend, ['date', 'risk_score', 'open_issues']),
            'severity_breakdown' => Arr::only($report->severity_breakdown ?? [], ['critical', 'high', 'medium', 'low', 'serious', 'moderate', 'minor']),
            'remediation_progress' => Arr::only($report->remediation_progress ?? [], ['critical', 'high', 'medium', 'low', 'serious', 'moderate', 'minor']),
            'compliance_status' => Arr::only($report->compliance_status ?? [], ['wcag_a', 'wcag_aa', 'wcag_aaa']),
            'legal_risk_rating' => $report->legal_risk_rating,
            'legal_precedents' => $this->onlyRecords($report->legal_precedents, [
                'case_name', 'year', 'outcome', 'relevance',
            ]),
            'recommendations' => $this->onlyRecords($report->recommendations, [
                'priority', 'title', 'rationale', 'category', 'action', 'due_by_quarter',
            ]),
            'property' => $property,
            'agency_name' => $agency?->name,
        ];
    }

    /**
     * @param  array{name: string, base_url: string}|null  $property
     * @return array<string, mixed>
     */
    private function conformance(Model $report, ?array $property): array
    {
        abort_unless($report instanceof ConformanceReport, 404);

        return [
            'type' => 'conformance',
            'product_name' => $report->product_name,
            'product_version' => $report->product_version,
            'edition' => $report->edition,
            'evaluation_methods' => $report->evaluation_methods ?? [],
            'evaluation_date' => $report->evaluation_date->toDateString(),
            'published_at' => $report->published_at?->toIso8601String(),
            'property' => $property,
            'criteria' => ConformanceReportCriterion::query()
                ->where('conformance_report_id', $report->id)
                ->orderBy('id')
                ->get(['criterion', 'level', 'title', 'conformance', 'remarks'])
                ->map(fn (ConformanceReportCriterion $criterion): array => [
                    'criterion' => $criterion->criterion,
                    'level' => $criterion->level,
                    'title' => $criterion->title,
                    'conformance' => $criterion->conformance->value,
                    'remarks' => $criterion->remarks,
                ])
                ->all(),
        ];
    }

    /**
     * @param  ?array<string, mixed>  $records
     * @param  list<string>  $fields
     * @return list<array<string, mixed>>
     */
    private function onlyRecords(?array $records, array $fields): array
    {
        return collect($records ?? [])
            ->filter(fn ($record): bool => is_array($record))
            ->map(fn (array $record): array => Arr::only($record, $fields))
            ->values()
            ->all();
    }
}
