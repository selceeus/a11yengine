<?php

namespace App\Domain\Audits;

use App\Enums\FindingSeverity;
use App\Enums\IssueStatus;
use App\Enums\PdfScanStatus;
use App\Enums\ScanStatus;
use App\Models\Audit;
use App\Models\Finding;
use App\Models\LighthouseResult;
use App\Models\PdfDocument;
use App\Models\Property;
use App\Models\Scan;
use App\Models\ScanPage;
use App\Models\Scopes\TenantScope;

class GatherAuditContext
{
    /**
     * Gather all relevant data for a property to build an AI audit prompt.
     *
     * @param  array<int, int>  $scanIds  Specific scan IDs to use; if empty, loads the last 3 completed scans.
     * @return array<string, mixed>
     */
    public function handle(int $propertyId, array $scanIds = []): array
    {
        $property = Property::withoutGlobalScopes()->findOrFail($propertyId);

        $scanQuery = Scan::withoutGlobalScopes()
            ->where('property_id', $propertyId)
            ->where('status', ScanStatus::Completed);

        if (! empty($scanIds)) {
            $scanQuery->whereIn('id', $scanIds);
        } else {
            $scanQuery->latest('completed_at')->limit(3);
        }

        $scans = $scanQuery->get();

        $maxIssues = config('ai.audit.max_issues_in_prompt', 30);

        $issues = \App\Models\Issue::withoutGlobalScope(TenantScope::class)
            ->where('property_id', $propertyId)
            ->whereIn('status', array_map(
                fn (IssueStatus $s) => $s->value,
                IssueStatus::activeStatuses()
            ))
            ->orderByDesc('risk_weight')
            ->limit($maxIssues)
            ->get(['rule_key', 'severity', 'wcag_category', 'wcag_criteria', 'description', 'occurrence_count', 'risk_weight', 'help_url']);

        return [
            'property' => $property->only(['id', 'name', 'base_url']),
            'scans' => $scans->map(fn (Scan $s) => $s->only(['id', 'pages_scanned', 'total_violations', 'completed_at'])),
            'issues' => $issues->toArray(),
            'severity_breakdown' => $this->buildSeverityBreakdown($scans->pluck('id')->all()),
            'top_pages' => $this->buildTopPages($scans->pluck('id')->all()),
            'lighthouse' => $this->buildLighthouseAverages($scans->pluck('id')->all()),
        ];
    }

    /**
     * @param  array<int, int>  $scanIds
     *                                    Distinct problems count unique rule and element pairs, so an element repeated across pages counts once.
     * @return list<array{scan_id: int, scan_date: string, total_issues: int, distinct_problems: int, critical: int, serious: int, moderate: int, minor: int}>
     */
    public function findingStatisticsByScan(?int $propertyId, array $scanIds): array
    {
        $scans = $this->completedScans($propertyId, $scanIds);

        if ($scans->isEmpty()) {
            return [];
        }

        $findingsByScan = Finding::withoutGlobalScopes()
            ->whereIn('scan_id', $scans->modelKeys())
            ->contributesToScanTotal()
            ->selectRaw('scan_id, severity, COUNT(*) as finding_count')
            ->groupBy('scan_id', 'severity')
            ->get()
            ->groupBy('scan_id');

        $distinctProblemsByScan = Finding::withoutGlobalScopes()
            ->whereIn('scan_id', $scans->modelKeys())
            ->contributesToScanTotal()
            ->select('scan_id', 'rule_key', 'element_identifier')
            ->distinct()
            ->get()
            ->countBy('scan_id');

        return $scans->map(function (Scan $scan) use ($findingsByScan, $distinctProblemsByScan): array {
            $counts = [
                'critical' => 0,
                'serious' => 0,
                'moderate' => 0,
                'minor' => 0,
            ];

            foreach ($findingsByScan->get($scan->id, collect()) as $finding) {
                $count = (int) $finding->finding_count;
                $severity = $finding->severity instanceof FindingSeverity
                    ? $finding->severity->value
                    : (string) $finding->severity;

                if (array_key_exists($severity, $counts)) {
                    $counts[$severity] = $count;
                }
            }

            return [
                'scan_id' => $scan->id,
                'scan_date' => $scan->completed_at?->format('F j, Y') ?? 'Not recorded',
                'total_issues' => (int) ($scan->total_violations ?? 0),
                'distinct_problems' => (int) $distinctProblemsByScan->get($scan->id, 0),
                ...$counts,
            ];
        })->all();
    }

    /**
     * @param  array<int, int>  $scanIds
     * @return list<array{scan_id: int, scan_date: string, total_issues: int, critical: int, serious: int, moderate: int, minor: int}>
     */
    public function screenReaderStatisticsByScan(?int $propertyId, array $scanIds): array
    {
        $scans = $this->completedScans($propertyId, $scanIds);

        if ($scans->isEmpty()) {
            return [];
        }

        $findingsByScan = Finding::withoutGlobalScopes()
            ->whereIn('scan_id', $scans->modelKeys())
            ->where('rule_key', 'like', 'sr-%')
            ->selectRaw('scan_id, severity, COUNT(*) as finding_count')
            ->groupBy('scan_id', 'severity')
            ->get()
            ->groupBy('scan_id');

        return $scans->map(function (Scan $scan) use ($findingsByScan): array {
            $counts = [
                'critical' => 0,
                'serious' => 0,
                'moderate' => 0,
                'minor' => 0,
            ];
            $total = 0;

            foreach ($findingsByScan->get($scan->id, collect()) as $finding) {
                $count = (int) $finding->finding_count;
                $total += $count;
                $severity = $finding->severity instanceof FindingSeverity
                    ? $finding->severity->value
                    : (string) $finding->severity;

                if (array_key_exists($severity, $counts)) {
                    $counts[$severity] = $count;
                }
            }

            return [
                'scan_id' => $scan->id,
                'scan_date' => $scan->completed_at?->format('F j, Y') ?? 'Not recorded',
                'total_issues' => $total,
                ...$counts,
            ];
        })->all();
    }

    /**
     * @param  array<int, int>  $scanIds
     * @return list<array{
     *     scan_id: int,
     *     scan_date: string,
     *     pdf_count: int,
     *     violation_count: int,
     *     documents: list<array{
     *         id: int,
     *         filename: string|null,
     *         url: string,
     *         violation_count: int|null
     *     }>
     * }>
     */
    public function pdfStatisticsByScan(?int $propertyId, array $scanIds): array
    {
        $scans = $this->completedScans($propertyId, $scanIds);

        if ($scans->isEmpty()) {
            return [];
        }

        $documentsByScan = PdfDocument::withoutGlobalScopes()
            ->where('property_id', $propertyId)
            ->whereIn('scan_id', $scans->modelKeys())
            ->orderBy('scan_id')
            ->orderBy('id')
            ->get(['id', 'scan_id', 'filename', 'url', 'status', 'violation_count'])
            ->groupBy('scan_id');

        return $scans->map(function (Scan $scan) use ($documentsByScan): array {
            $documents = $documentsByScan->get($scan->id, collect());

            return [
                'scan_id' => $scan->id,
                'scan_date' => $scan->completed_at?->format('F j, Y') ?? 'Not recorded',
                'pdf_count' => $documents->count(),
                'violation_count' => (int) $documents
                    ->filter(fn (PdfDocument $document) => $document->status === PdfScanStatus::Completed)
                    ->sum('violation_count'),
                'documents' => $documents->map(fn (PdfDocument $document): array => [
                    'id' => $document->id,
                    'filename' => $document->filename,
                    'url' => $document->url,
                    'violation_count' => $document->status === PdfScanStatus::Completed
                        ? $document->violation_count
                        : null,
                ])->all(),
            ];
        })->all();
    }

    /**
     * @param  iterable<Audit>  $audits
     * @return array<int, array{count_basis: string, total_issues: int, critical: int, serious: int, moderate: int, minor: int}>
     */
    public function summaryStatisticsForAudits(iterable $audits): array
    {
        $audits = collect($audits)->values();
        $scanIds = $audits
            ->flatMap(fn (Audit $audit) => $audit->source_scan_ids ?? [])
            ->unique()
            ->values()
            ->all();

        $summaryByAudit = $audits->mapWithKeys(fn (Audit $audit): array => [
            $audit->id => [
                'count_basis' => 'scan_total_violations',
                'total_issues' => 0,
                'critical' => 0,
                'serious' => 0,
                'moderate' => 0,
                'minor' => 0,
            ],
        ])->all();

        if ($scanIds === []) {
            return $summaryByAudit;
        }

        $scans = Scan::withoutGlobalScopes()
            ->whereIn('id', $scanIds)
            ->whereIn('property_id', $audits->pluck('property_id')->unique())
            ->where('status', ScanStatus::Completed)
            ->get(['id', 'property_id', 'total_violations'])
            ->keyBy('id');

        $findingsByScan = Finding::withoutGlobalScopes()
            ->whereIn('scan_id', $scans->modelKeys())
            ->contributesToScanTotal()
            ->selectRaw('scan_id, severity, COUNT(*) as finding_count')
            ->groupBy('scan_id', 'severity')
            ->get()
            ->groupBy('scan_id');

        foreach ($audits as $audit) {
            foreach (array_unique($audit->source_scan_ids ?? []) as $scanId) {
                $scan = $scans->get($scanId);

                if ($scan === null || $scan->property_id !== $audit->property_id) {
                    continue;
                }

                $summaryByAudit[$audit->id]['total_issues'] += (int) ($scan->total_violations ?? 0);

                foreach ($findingsByScan->get($scan->id, collect()) as $finding) {
                    $severity = $finding->severity instanceof FindingSeverity
                        ? $finding->severity->value
                        : (string) $finding->severity;

                    if (array_key_exists($severity, $summaryByAudit[$audit->id])) {
                        $summaryByAudit[$audit->id][$severity] += (int) $finding->finding_count;
                    }
                }
            }
        }

        return $summaryByAudit;
    }

    /**
     * @return array<string, int>
     */
    private function buildSeverityBreakdown(array $scanIds): array
    {
        $rows = Finding::withoutGlobalScopes()
            ->whereIn('scan_id', $scanIds)
            ->contributesToScanTotal()
            ->selectRaw('severity, COUNT(*) as total')
            ->groupBy('severity')
            ->pluck('total', 'severity')
            ->all();

        arsort($rows);

        return $rows;
    }

    /**
     * @param  array<int, int>  $scanIds
     * @return \Illuminate\Database\Eloquent\Collection<int, Scan>
     */
    private function completedScans(?int $propertyId, array $scanIds): \Illuminate\Database\Eloquent\Collection
    {
        if ($propertyId === null || $scanIds === []) {
            return new \Illuminate\Database\Eloquent\Collection;
        }

        return Scan::withoutGlobalScopes()
            ->where('property_id', $propertyId)
            ->where('status', ScanStatus::Completed)
            ->whereIn('id', $scanIds)
            ->orderByDesc('completed_at')
            ->get(['id', 'completed_at', 'total_violations']);
    }

    /**
     * @param  array<int, int>  $scanIds
     * @return array<int, array<string, mixed>>
     */
    private function buildTopPages(array $scanIds): array
    {
        if (empty($scanIds)) {
            return [];
        }

        return ScanPage::withoutGlobalScopes()
            ->whereIn('scan_id', $scanIds)
            ->orderByDesc('violations_count')
            ->limit(10)
            ->get(['url', 'violations_count'])
            ->toArray();
    }

    /**
     * @param  array<int, int>  $scanIds
     * @return array<string, float|null>
     */
    private function buildLighthouseAverages(array $scanIds): array
    {
        if (empty($scanIds)) {
            return [
                'performance' => null,
                'accessibility' => null,
                'best_practices' => null,
                'seo' => null,
            ];
        }

        $row = LighthouseResult::withoutGlobalScopes()
            ->whereIn('scan_id', $scanIds)
            ->selectRaw('AVG(performance_score) as performance, AVG(accessibility_score) as accessibility, AVG(best_practices_score) as best_practices, AVG(seo_score) as seo')
            ->first();

        return [
            'performance' => $row?->performance !== null ? round((float) $row->performance, 1) : null,
            'accessibility' => $row?->accessibility !== null ? round((float) $row->accessibility, 1) : null,
            'best_practices' => $row?->best_practices !== null ? round((float) $row->best_practices, 1) : null,
            'seo' => $row?->seo !== null ? round((float) $row->seo, 1) : null,
        ];
    }
}
