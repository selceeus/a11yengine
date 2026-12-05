<?php

namespace App\Services;

use App\Enums\IssueStatus;
use App\Models\GovernanceReport;
use App\Models\Issue;
use App\Models\Property;
use App\Models\PropertyRiskSnapshot;
use App\Models\RemediationEmbedding;
use App\Models\WcagEmbedding;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;

class InsightContextService
{
    public function __construct(private readonly RagRetrievalService $rag) {}

    /**
     * @return array{sources: list<array<string, mixed>>, coverage: string}
     */
    public function retrieve(int $agencyId, ?int $propertyId, string $question): array
    {
        $properties = Property::query()->where('agency_id', $agencyId)
            ->when($propertyId !== null, fn (Builder $query) => $query->whereKey($propertyId));
        if ($propertyId !== null) {
            $properties->firstOrFail();
        }

        $issues = Issue::query()->where('agency_id', $agencyId)
            ->whereIn('property_id', (clone $properties)->select('id'));
        $propertyCount = (clone $properties)->count();
        $sources = [[
            'id' => 'portfolio',
            'label' => $propertyId === null ? 'Agency property and issue totals' : 'Property issue totals',
            'url' => $propertyId === null ? route('properties.index') : route('properties.show', $propertyId),
            'data' => [
                'as_of' => now()->toIso8601String(),
                'property_count' => $propertyCount,
                'issues_by_status_and_severity' => (clone $issues)
                    ->selectRaw('status, severity, COUNT(*) as issue_count, SUM(occurrence_count) as occurrences')
                    ->groupBy('status', 'severity')->get()->toArray(),
            ],
        ]];

        $ranked = (clone $properties)->withCount([
            'issues as active_issues_count' => fn (Builder $query) => $query
                ->where('agency_id', $agencyId)->whereIn('status', IssueStatus::activeStatusValues()),
        ])->orderByDesc('active_issues_count')->orderBy('id');
        $terms = collect(preg_split('/[^\pL\pN.-]+/u', $question))
            ->filter(fn (string $word) => mb_strlen($word) >= 4)->take(8)->values();
        $matches = (clone $ranked)->where(function (Builder $query) use ($terms): void {
            foreach ($terms as $word) {
                $query->orWhereRaw('LOWER(name) LIKE ?', ['%'.mb_strtolower($word).'%']);
            }
            if ($terms->isEmpty()) {
                $query->whereRaw('1 = 0');
            }
        })->limit(20)->get(['id', 'name']);
        $selected = $matches->merge((clone $ranked)->limit(20)->get(['id', 'name']))
            ->unique('id')->take(20)->values();
        $ids = $selected->pluck('id');

        $selected->load([
            'scans' => fn (HasMany $query) => $query->where('agency_id', $agencyId)
                ->where('status', 'completed')->orderByDesc('completed_at')->orderByDesc('id')->limit(1)
                ->select(['id', 'property_id', 'pages_scanned', 'total_violations', 'completed_at']),
            'audits' => fn (HasMany $query) => $query->where('agency_id', $agencyId)
                ->where('status', 'completed')->orderByDesc('generated_at')->orderByDesc('id')->limit(1)
                ->select(['id', 'property_id', 'overall_score', 'executive_summary', 'generated_at']),
        ]);
        $snapshots = PropertyRiskSnapshot::query()->whereIn('property_id', $ids)
            ->where('snapshot_date', '>=', now()->subDays(90)->toDateString())
            ->orderBy('snapshot_date')
            ->get(['property_id', 'risk_score', 'open_issue_count', 'snapshot_date'])
            ->groupBy('property_id');
        foreach ($selected as $property) {
            $history = $snapshots->get($property->id, collect());
            $latestScan = $property->scans->first();
            $latestAudit = $property->audits->first();
            $sources[] = [
                'id' => 'property-'.$property->id,
                'label' => $property->name.' - property insights',
                'url' => route('properties.show', $property->id),
                'data' => [
                    'name' => $property->name,
                    'active_issue_count' => $property->active_issues_count,
                    'latest_completed_scan' => $latestScan?->toArray(),
                    'risk_history_90_days' => [
                        'first' => $history->first()?->toArray(),
                        'latest' => $history->last()?->toArray(),
                        'snapshot_count' => $history->count(),
                        'score_definition' => '0-100, lower is riskier; endpoints do not establish a continuous trend.',
                    ],
                    'latest_ai_audit' => $latestAudit ? [
                        'score' => $latestAudit->overall_score,
                        'summary' => mb_substr($latestAudit->executive_summary ?? '', 0, 1500),
                        'generated_at' => $latestAudit->generated_at?->toIso8601String(),
                        'coverage' => 'Previous AI opinion, not verified compliance.',
                    ] : null,
                ],
            ];
        }

        $detailQuery = (clone $issues)->whereIn('property_id', $ids)
            ->orderByDesc('risk_weight')->orderByDesc('id');
        $columns = ['id', 'rule_key', 'severity', 'status', 'description', 'wcag_criteria', 'resolution_notes'];
        $details = (clone $detailQuery)
            ->where(function (Builder $query) use ($terms): void {
                foreach ($terms as $word) {
                    $query->orWhereRaw('LOWER(description) LIKE ?', ['%'.mb_strtolower($word).'%'])
                        ->orWhereRaw('LOWER(rule_key) LIKE ?', ['%'.mb_strtolower($word).'%']);
                }
                if ($terms->isEmpty()) {
                    $query->whereRaw('1 = 1');
                }
            })->limit(15)->get($columns)
            ->merge((clone $detailQuery)->limit(15)->get($columns))->unique('id')->take(15);
        foreach ($details as $issue) {
            $sources[] = [
                'id' => 'issue-'.$issue->id,
                'label' => $issue->rule_key.' - issue #'.$issue->id,
                'url' => route('issues.show', $issue->id),
                'data' => [
                    'rule_key' => $issue->rule_key, 'severity' => $issue->severity->value,
                    'status' => $issue->status->value, 'wcag_criteria' => $issue->wcag_criteria,
                    'description' => mb_substr($issue->description ?? '', 0, 1000),
                    'resolution_notes' => mb_substr($issue->resolution_notes ?? '', 0, 1000),
                ],
            ];
        }

        $reports = GovernanceReport::query()->where('agency_id', $agencyId)->where('status', 'completed')
            ->when($propertyId !== null, fn (Builder $query) => $query->where('property_id', $propertyId))
            ->orderByDesc('generated_at')->limit(3)
            ->get(['id', 'executive_narrative', 'period_from', 'period_to', 'generated_at']);
        foreach ($reports as $report) {
            $sources[] = [
                'id' => 'governance-'.$report->id,
                'label' => 'Governance report #'.$report->id,
                'url' => route('governance.show', $report->id),
                'data' => [
                    'narrative' => mb_substr($report->executive_narrative ?? '', 0, 2000),
                    'period_from' => $report->period_from?->toDateString(),
                    'period_to' => $report->period_to?->toDateString(),
                    'generated_at' => $report->generated_at?->toIso8601String(),
                    'coverage' => 'Historical AI opinion, not verified current compliance.',
                ],
            ];
        }

        if (WcagEmbedding::query()->exists()) {
            foreach ($this->rag->findWcagChunks($question, 3) as $index => $chunk) {
                $sources[] = [
                    'id' => 'wcag-'.$index, 'label' => 'WCAG '.$chunk['criterion'].' '.$chunk['title'],
                    'url' => 'https://www.w3.org/TR/WCAG22/',
                    'data' => array_merge($chunk, ['chunk' => mb_substr($chunk['chunk'], 0, 2000)]),
                ];
            }
        }

        if (RemediationEmbedding::query()->whereHas('issue', fn (Builder $query) => $query
            ->where('agency_id', $agencyId)
            ->when($propertyId !== null, fn (Builder $query) => $query->where('property_id', $propertyId)))->exists()) {
            foreach ($this->rag->findSimilarRemediations($question, 3, $agencyId, $propertyId) as $index => $pattern) {
                $sources[] = [
                    'id' => 'remediation-'.$index, 'label' => $pattern['rule_key'].' - agency remediation pattern',
                    'url' => route('issues.index'),
                    'data' => [
                        'description' => mb_substr($pattern['description'], 0, 1000),
                        'resolution' => mb_substr($pattern['resolution'], 0, 1500),
                        'outcome' => $pattern['outcome'], 'indexed_pattern_count' => $pattern['resolved_count'],
                    ],
                ];
            }
        }

        return [
            'sources' => $sources,
            'coverage' => "Totals cover all {$propertyCount} properties in the selected scope. Details cover "
                .$selected->count().' properties (name matches first, then most active issues), latest completed scans/audits, '
                .'first/latest risk snapshots within 90 days, up to 15 issues (keyword matches first, then highest risk weight), 3 latest governance reports, '
                .'and up to 3 semantic WCAG and agency-only remediation matches when indexed. '
                .'Missing records mean unavailable evidence, not zero risk. Detailed rankings and history are not exhaustive.',
        ];
    }
}
