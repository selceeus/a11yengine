<?php

namespace App\Domain\Governance;

use App\Ai\Agents\GovernanceAgent;
use App\Enums\GovernanceReportStatus;
use App\Enums\IssueStatus;
use App\Models\AgencyRiskSnapshot;
use App\Models\ContentAudit;
use App\Models\GovernanceReport;
use App\Models\Issue;
use App\Models\Property;
use App\Models\PropertyRiskSnapshot;
use App\Models\RiskAdvisory;
use App\Models\Scan;
use App\Models\ScanMetric;
use App\Models\Scopes\TenantScope;
use App\Services\RagRetrievalService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Date;

class AiGovernanceService
{
    public function __construct(private readonly RagRetrievalService $ragService) {}

    /**
     * Generate the AI governance report, populating all data and narrative fields.
     */
    public function generate(GovernanceReport $report): void
    {
        $periodFrom = Carbon::parse($report->period_from);
        $periodTo = Carbon::parse($report->period_to);
        $periodLabel = $periodFrom->toDateString().' to '.$periodTo->toDateString();

        if ($report->report_scope === 'agency') {
            [$scopeName, $context, $dataFields] = $this->gatherAgencyContext($report, $periodFrom, $periodTo);
        } else {
            [$scopeName, $context, $dataFields] = $this->gatherPropertyContext($report, $periodFrom, $periodTo);
        }

        $prompt = $this->buildPrompt($context, $scopeName, $periodLabel);

        $response = GovernanceAgent::make()->prompt($prompt);
        $result = json_decode($response->text, true) ?? [];

        $report->update(array_merge($dataFields, [
            'executive_narrative' => $result['executive_narrative'] ?? '',
            'legal_risk_rating' => $result['legal_risk_rating'] ?? null,
            'legal_precedents' => $result['legal_precedents'] ?? [],
            'recommendations' => $result['recommendations'] ?? [],
            'prompt_context' => $prompt,
            'raw_ai_response' => $response->text,
            'status' => GovernanceReportStatus::Completed,
            'generated_at' => Date::now(),
        ]));
    }

    /**
     * Gather context for a property-scoped report.
     *
     * @return array{0: string, 1: array<string, mixed>, 2: array<string, mixed>}
     */
    private function gatherPropertyContext(GovernanceReport $report, Carbon $periodFrom, Carbon $periodTo): array
    {
        $property = Property::withoutGlobalScopes()->findOrFail($report->property_id);
        $scopeName = $property->name.' ('.$property->base_url.')';

        // Risk trend from property snapshots in the period
        $snapshots = PropertyRiskSnapshot::where('property_id', $report->property_id)
            ->whereBetween('snapshot_date', [$periodFrom->toDateString(), $periodTo->toDateString()])
            ->orderBy('snapshot_date')
            ->get(['snapshot_date', 'risk_score', 'open_issue_count'])
            ->map(fn ($s) => [
                'date' => $s->snapshot_date->toDateString(),
                'risk_score' => $s->risk_score,
                'open_issues' => $s->open_issue_count,
            ])
            ->values()
            ->all();

        // Issue severity breakdown (all time, grouped by severity × status)
        $severityBreakdown = $this->buildSeverityBreakdown($report->property_id, null);

        // Remediation progress within the period
        $remediationProgress = $this->buildRemediationProgress($report->property_id, null, $periodFrom, $periodTo);

        // WCAG compliance from active issues
        $complianceStatus = $this->buildComplianceStatus($report->property_id, null);

        // Scan history in period
        $scans = Scan::withoutGlobalScopes()
            ->where('property_id', $report->property_id)
            ->where('completed_at', '>=', $periodFrom)
            ->where('completed_at', '<', $periodTo->copy()->addDay())
            ->orderBy('completed_at')
            ->get(['id', 'pages_scanned', 'total_violations', 'completed_at'])
            ->map(fn ($s) => [
                'id' => $s->id,
                'pages_scanned' => $s->pages_scanned,
                'total_violations' => $s->total_violations,
                'completed_at' => $s->completed_at?->toDateString(),
            ])
            ->values()
            ->all();

        // Latest risk advisory priorities (top 5)
        $latestAdvisory = RiskAdvisory::withoutGlobalScopes()
            ->where('property_id', $report->property_id)
            ->where('status', 'completed')
            ->latest()
            ->first(['id', 'priorities', 'total_recommendations', 'generated_at']);

        $topPriorities = collect($latestAdvisory?->priorities ?? [])->take(5)->values()->all();

        // Latest content audit issues (top 5)
        $latestContentAudit = ContentAudit::withoutGlobalScopes()
            ->where('property_id', $report->property_id)
            ->where('status', 'completed')
            ->latest()
            ->first(['id', 'content_issues', 'total_issues', 'generated_at']);

        $topContentIssues = collect($latestContentAudit?->content_issues ?? [])->take(5)->values()->all();

        // Open issue counts for AI context
        $openIssueCounts = Issue::withoutGlobalScope(TenantScope::class)
            ->where('property_id', $report->property_id)
            ->whereIn('status', IssueStatus::activeStatusValues())
            ->selectRaw('severity, COUNT(*) as total')
            ->groupBy('severity')
            ->pluck('total', 'severity')
            ->all();

        $latestExperienceScore = ScanMetric::withoutGlobalScopes()
            ->join('scans', 'scans.id', '=', 'scan_metrics.scan_id')
            ->where('scans.property_id', $report->property_id)
            ->where('scans.completed_at', '>=', $periodFrom)
            ->where('scans.completed_at', '<', $periodTo->copy()->addDay())
            ->where('scan_metrics.metric_name', 'experience_score')
            ->whereNull('scan_metrics.page_id')
            ->orderByDesc('scans.completed_at')
            ->orderByDesc('scan_metrics.scan_id')
            ->value('scan_metrics.metric_value');

        $dataFields = [
            'risk_trend' => $snapshots,
            'severity_breakdown' => $severityBreakdown,
            'remediation_progress' => $remediationProgress,
            'compliance_status' => $complianceStatus,
            'summary_cards' => $this->buildSummaryCards($openIssueCounts, $remediationProgress, $latestExperienceScore),
        ];

        $context = [
            'scope' => 'property',
            'property' => array_merge($property->only(['id', 'name', 'base_url']), ['industry' => $property->industry?->value]),
            'risk_trend' => $snapshots,
            'severity_breakdown' => $severityBreakdown,
            'remediation_progress' => $remediationProgress,
            'compliance_status' => $complianceStatus,
            'scans_in_period' => $scans,
            'open_issue_counts' => $openIssueCounts,
            'top_risk_priorities' => $topPriorities,
            'top_content_issues' => $topContentIssues,
            'advisory_id' => $latestAdvisory?->id,
            'content_audit_id' => $latestContentAudit?->id,
            'experience_score' => $latestExperienceScore !== null ? (float) $latestExperienceScore : null,
        ];

        return [$scopeName, $context, $dataFields];
    }

    /**
     * Gather context for an agency-scoped report.
     *
     * @return array{0: string, 1: array<string, mixed>, 2: array<string, mixed>}
     */
    private function gatherAgencyContext(GovernanceReport $report, Carbon $periodFrom, Carbon $periodTo): array
    {
        $agencyId = $report->agency_id;
        $scopeName = 'Agency-wide Report';

        // Agency risk trend
        $snapshots = AgencyRiskSnapshot::where('agency_id', $agencyId)
            ->whereBetween('snapshot_date', [$periodFrom->toDateString(), $periodTo->toDateString()])
            ->orderBy('snapshot_date')
            ->get(['snapshot_date', 'risk_score', 'open_issue_count'])
            ->map(fn ($s) => [
                'date' => $s->snapshot_date->toDateString(),
                'risk_score' => $s->risk_score,
                'open_issues' => $s->open_issue_count,
            ])
            ->values()
            ->all();

        // Severity breakdown across all agency properties
        $severityBreakdown = $this->buildSeverityBreakdown(null, $agencyId);
        $remediationProgress = $this->buildRemediationProgress(null, $agencyId, $periodFrom, $periodTo);
        $complianceStatus = $this->buildComplianceStatus(null, $agencyId);

        // Property count + scan summaries
        $properties = Property::withoutGlobalScopes()
            ->where('agency_id', $agencyId)
            ->orderBy('name')
            ->get(['id', 'name', 'base_url']);

        $openIssueCounts = Issue::withoutGlobalScope(TenantScope::class)
            ->where('agency_id', $agencyId)
            ->whereIn('status', IssueStatus::activeStatusValues())
            ->selectRaw('severity, COUNT(*) as total')
            ->groupBy('severity')
            ->pluck('total', 'severity')
            ->all();

        $avgExperienceScore = ScanMetric::withoutGlobalScopes()
            ->join('scans', 'scans.id', '=', 'scan_metrics.scan_id')
            ->where('scans.agency_id', $agencyId)
            ->where('scans.completed_at', '>=', $periodFrom)
            ->where('scans.completed_at', '<', $periodTo->copy()->addDay())
            ->where('scan_metrics.metric_name', 'experience_score')
            ->whereNull('scan_metrics.page_id')
            ->avg('scan_metrics.metric_value');

        $dataFields = [
            'risk_trend' => $snapshots,
            'severity_breakdown' => $severityBreakdown,
            'remediation_progress' => $remediationProgress,
            'compliance_status' => $complianceStatus,
            'summary_cards' => $this->buildSummaryCards($openIssueCounts, $remediationProgress, $avgExperienceScore),
        ];

        $context = [
            'scope' => 'agency',
            'properties' => $properties->map->only(['id', 'name', 'base_url'])->values()->all(),
            'property_count' => $properties->count(),
            'risk_trend' => $snapshots,
            'severity_breakdown' => $severityBreakdown,
            'remediation_progress' => $remediationProgress,
            'compliance_status' => $complianceStatus,
            'open_issue_counts' => $openIssueCounts,
            'experience_score_avg' => $avgExperienceScore !== null ? round((float) $avgExperienceScore, 2) : null,
        ];

        return [$scopeName, $context, $dataFields];
    }

    /**
     * Build severity × status breakdown for a property or agency.
     *
     * @return array<string, array<string, int>>
     */
    private function buildSeverityBreakdown(?int $propertyId, ?int $agencyId): array
    {
        $query = Issue::withoutGlobalScope(TenantScope::class);

        if ($propertyId !== null) {
            $query->where('property_id', $propertyId);
        } else {
            $query->where('agency_id', $agencyId);
        }

        $rows = $query
            ->selectRaw('severity, status, COUNT(*) as total')
            ->groupBy('severity', 'status')
            ->get();

        $breakdown = [];

        foreach ($rows as $row) {
            $sev = $row->severity instanceof \App\Enums\IssueSeverity ? $row->severity->value : (string) $row->severity;
            $status = $row->status instanceof IssueStatus ? $row->status->value : (string) $row->status;
            $bucket = match (true) {
                in_array($status, ['open', 'in_progress']) => 'open',
                $status === 'resolved' => 'resolved',
                default => 'ignored',
            };

            $breakdown[$sev][$bucket] = ($breakdown[$sev][$bucket] ?? 0) + (int) $row->total;
        }

        return $breakdown;
    }

    /**
     * Count currently resolved issues whose resolution was recorded in the period.
     *
     * @return array<string, array<string, int>>
     */
    private function buildRemediationProgress(?int $propertyId, ?int $agencyId, Carbon $periodFrom, Carbon $periodTo): array
    {
        $query = Issue::withoutGlobalScope(TenantScope::class);

        if ($propertyId !== null) {
            $query->where('property_id', $propertyId);
        } else {
            $query->where('agency_id', $agencyId);
        }

        $rows = $query
            ->where('status', IssueStatus::Resolved->value)
            ->where('resolved_at', '>=', $periodFrom)
            ->where('resolved_at', '<', $periodTo->copy()->addDay())
            ->selectRaw('severity, COUNT(*) as total')
            ->groupBy('severity')
            ->get();

        $progress = [];

        foreach ($rows as $row) {
            $sev = $row->severity instanceof \App\Enums\IssueSeverity ? $row->severity->value : (string) $row->severity;
            $progress[$sev]['resolved_in_period'] = (int) $row->total;
        }

        return $progress;
    }

    /**
     * Build WCAG compliance grid by counting distinct wcag_criteria being violated per level.
     *
     * Uses the wcag_criteria column (e.g. "1.4.3 AA", "1.1.1 A") which correctly encodes the
     * conformance level, rather than wcag_category which stores WCAG principles (perceivable,
     * operable, etc.) and is unsuitable for level-based compliance calculations.
     *
     * @return array<string, array<string, int>>
     */
    private function buildComplianceStatus(?int $propertyId, ?int $agencyId): array
    {
        $query = Issue::withoutGlobalScope(TenantScope::class);

        if ($propertyId !== null) {
            $query->where('property_id', $propertyId);
        } else {
            $query->where('agency_id', $agencyId);
        }

        // Group by distinct criterion so each SC counts once regardless of how many violations exist.
        $rows = $query
            ->whereNotNull('wcag_criteria')
            ->whereIn('status', IssueStatus::activeStatusValues())
            ->selectRaw('DISTINCT wcag_criteria')
            ->get();

        $failMap = ['wcag_a' => 0, 'wcag_aa' => 0, 'wcag_aaa' => 0];

        foreach ($rows as $row) {
            $level = $this->parseLevelFromCriteria((string) $row->wcag_criteria);

            if ($level === null) {
                continue;
            }

            $failMap[$level]++;
        }

        return [
            'wcag_a' => ['fail' => $failMap['wcag_a']],
            'wcag_aa' => ['fail' => $failMap['wcag_aa']],
            'wcag_aaa' => ['fail' => $failMap['wcag_aaa']],
        ];
    }

    /**
     * @param  array<string, int>  $openIssueCounts
     * @param  array<string, array<string, int>>  $remediationProgress
     * @return list<array{title: string, value: int|float, unit: ?string}>
     */
    private function buildSummaryCards(array $openIssueCounts, array $remediationProgress, mixed $experienceScore): array
    {
        $cards = [
            ['title' => 'Open issues at generation', 'value' => array_sum($openIssueCounts), 'unit' => null],
            ['title' => 'Critical and high open issues', 'value' => ($openIssueCounts['critical'] ?? 0) + ($openIssueCounts['high'] ?? 0), 'unit' => null],
            ['title' => 'Currently resolved in period', 'value' => array_sum(array_column($remediationProgress, 'resolved_in_period')), 'unit' => null],
        ];

        if ($experienceScore !== null) {
            $cards[] = ['title' => 'Experience score', 'value' => round((float) $experienceScore, 2), 'unit' => '/100'];
        }

        return $cards;
    }

    /**
     * Derive the wcag level key from a wcag_criteria string like "1.4.3 AA" or "2.4.3 A".
     */
    private function parseLevelFromCriteria(string $criteria): ?string
    {
        if (str_ends_with($criteria, ' AAA')) {
            return 'wcag_aaa';
        }

        if (str_ends_with($criteria, ' AA')) {
            return 'wcag_aa';
        }

        if (str_ends_with($criteria, ' A')) {
            return 'wcag_a';
        }

        return null;
    }

    /**
     * Build the governance prompt.
     *
     * @param  array<string, mixed>  $context
     */
    public function buildPrompt(array $context, string $scopeName, string $periodLabel): string
    {
        $contextJson = json_encode($context, JSON_PRETTY_PRINT);
        $ragSection = $this->buildRagSection($context);

        return <<<PROMPT
You are producing an AI Governance Report for "{$scopeName}" covering the period {$periodLabel}.

## Your Task
Using the data provided below, produce:
1. An `executive_narrative` — 3-5 paragraph plain-English summary of the accessibility posture, risk trends, and key findings suitable for a non-technical executive audience.
2. `legal_risk_rating` — "high", "medium", or "low" based on the severity of open issues and the supplied ADA legal precedents.
3. `legal_precedents` — up to 5 relevant ADA lawsuit cases from the knowledge base below.
4. `recommendations` — up to 5 prioritised, actionable recommendations with traceable `source_refs`.

## Data
{$contextJson}

{$ragSection}
---

Return a single JSON object only (no markdown fences, no prose outside the JSON):

{
  "executive_narrative": "<3-5 paragraphs of plain-English executive summary>",
  "legal_risk_rating": "<high|medium|low>",
  "legal_precedents": [
    {
      "case_name": "<ADA case name from knowledge base>",
      "year": <year filed or null>,
      "outcome": "<plaintiff_won|defendant_won|settled>",
      "relevance": "<1-2 sentences explaining why this case matters for the current accessibility posture>"
    }
  ],
  "recommendations": [
    {
      "priority": "high|medium|low",
      "title": "<short action title>",
      "rationale": "<why this matters — reference specific data points>",
      "category": "<category label>",
      "action": "<specific actionable steps>",
      "due_by_quarter": "<e.g. Q2 2026>",
      "source_refs": [
        { "type": "issue|scan|audit|advisory|content_audit", "id": <int>, "label": "<label>", "url": "<url>" }
      ]
    }
  ]
}

Rules:
- Base all numbers, trends, and rationale on the provided data — do not fabricate statistics.
- Do not infer WCAG passes, pass rates, or conformance from an absence of recorded issues.
- Remediation counts include only issues currently resolved with a resolution date in the reporting period.
- Only include source_refs that have a real `id` from the data you were given.
- Keep `executive_narrative` free of jargon; assume the reader is a senior manager, not a developer.
- Prioritise recommendations by user impact and compliance risk.
- For `legal_precedents`, only reference cases from the ADA Legal Precedents section above — do not invent case names.
- Set `legal_risk_rating` to "high" if multiple plaintiff-won or settled cases match the current violation types, "medium" if there is some overlap, and "low" if no relevant precedents exist.
PROMPT;
    }

    /**
     * Build a supplementary RAG context block for governance report narrative.
     * Returns an empty string if the knowledge base is empty or unavailable.
     *
     * @param  array<string, mixed>  $context
     */
    private function buildRagSection(array $context): string
    {
        try {
            $sections = '';
            $industry = $context['property']['industry'] ?? null;

            $lawsuits = $this->ragService->findLawsuits(
                'web accessibility ADA compliance violations legal risk '.($industry ?? ''),
                3,
                $industry !== null ? [$industry] : null,
            );

            if (! empty($lawsuits)) {
                $sections .= "## ADA Legal Precedents (Knowledge Base)\n";

                foreach ($lawsuits as $case) {
                    $settlement = $case['settlement_amount'] !== null
                        ? ' — $'.number_format((int) $case['settlement_amount']).' settlement'
                        : '';
                    $sections .= "\n- **{$case['case_name']}** ({$case['filed_year']}, {$case['industry']}): {$case['summary']}{$settlement}";
                }

                $sections .= "\n\n";
            }

            $wcagChunks = $this->ragService->findWcagChunks(
                'accessibility compliance risk governance executive summary remediation',
                3,
                null,
            );

            if (! empty($wcagChunks)) {
                $sections .= "## WCAG Compliance Context (Knowledge Base)\n";

                foreach ($wcagChunks as $chunk) {
                    $sections .= "\n**{$chunk['criterion']} {$chunk['title']}**: {$chunk['chunk']}";
                }

                $sections .= "\n\n";
            }

            return $sections;
        } catch (\Throwable) {
            return '';
        }
    }
}
