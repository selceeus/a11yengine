<?php

namespace App\Domain\Risk;

use App\Enums\IssueActivityType;
use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use App\Enums\ScanPageStatus;
use App\Enums\ScanStatus;
use App\Models\Finding;
use App\Models\Issue;
use App\Models\IssueActivity;
use App\Models\Organization;
use App\Models\Property;
use App\Models\Scan;
use App\Models\ScanPage;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;

class CalculateRiskTrendMetrics
{
    private const SEVERITY_POINTS = [
        'critical' => 4,
        'high' => 3,
        'medium' => 2,
        'low' => 1,
    ];

    private const AGE_MULTIPLIERS = [
        'under_31_days' => 1,
        '31_to_60_days' => 1.25,
        '61_to_90_days' => 1.5,
        'over_90_days' => 2,
    ];

    private const WCAG_MULTIPLIERS = [
        'A' => 1.5,
        'AA' => 1.25,
        'AAA' => 1,
    ];

    /** @var array<string, string>|null */
    private ?array $wcagLevels = null;

    /**
     * @return array{
     *     risk_index: int|null,
     *     risk_band: string|null,
     *     risk_index_unavailable_reason: string|null,
     *     raw_weighted_score: int|null,
     *     audited_page_count: int,
     *     audited_property_count: int,
     *     severity_breakdown: array{critical: int, high: int, medium: int, low: int}|null,
     *     persistence_count: int|null,
     *     new_issue_count: int,
     *     resolved_issue_count: int|null,
     *     net_issue_delta_30d: int|null
     * }
     */
    public function handle(Organization|Property $entity, CarbonInterface $asOf): array
    {
        $asOf = CarbonImmutable::instance($asOf)->endOfDay();
        $auditedPagesByProperty = $this->auditedPagesByProperty($entity, $asOf);
        $pagesCount = array_sum(array_map('count', $auditedPagesByProperty));
        $issues = $this->issuesFor($entity)
            ->filter(fn (Issue $issue): bool => isset(
                $auditedPagesByProperty[$issue->property_id][$issue->page_url],
            ))
            ->values();
        $issueIds = $issues->modelKeys();
        $eligibleScanIds = $this->eligibleScans($entity, $asOf)->select('id');

        $findingsByIssue = $issueIds === []
            ? collect()
            : Finding::withoutGlobalScopes()
                ->whereIn('issue_id', $issueIds)
                ->whereIn('scan_id', $eligibleScanIds)
                ->whereNotNull('detected_at')
                ->where('detected_at', '<=', $asOf)
                ->selectRaw('issue_id, MIN(detected_at) as first_detected_at, COUNT(DISTINCT scan_id) as scan_count')
                ->groupBy('issue_id')
                ->get()
                ->keyBy('issue_id');

        $activities = $issueIds === []
            ? collect()
            : IssueActivity::query()
                ->whereIn('issue_id', $issueIds)
                ->where('type', IssueActivityType::StatusChange->value)
                ->orderBy('created_at')
                ->orderBy('id')
                ->get(['id', 'issue_id', 'metadata', 'created_at'])
                ->groupBy('issue_id');

        $severityBreakdown = array_fill_keys(array_keys(self::SEVERITY_POINTS), 0);
        $weightedPoints = 0.0;
        $persistenceCount = 0;
        $rawWeightedScore = 0;
        $statusHistoryUnavailable = false;
        $newCount = 0;
        $newCount30Days = 0;
        $resolvedCount = 0;
        $resolvedCount30Days = 0;
        $windowStart = $asOf->startOfDay()->subDays(29);

        foreach ($issues as $issue) {
            $finding = $findingsByIssue->get($issue->id);
            $detectedAt = $this->detectedAt($issue, $finding?->first_detected_at);

            if ($detectedAt === null || $detectedAt->gt($asOf)) {
                continue;
            }

            $issueActivities = $activities->get($issue->id, collect());
            $status = $this->statusAt($issue, $issueActivities, $asOf);
            $newOn = $detectedAt->toDateString() === $asOf->toDateString();

            if ($newOn) {
                $newCount++;
            }

            if ($detectedAt->betweenIncluded($windowStart, $asOf)) {
                $newCount30Days++;
            }

            $resolvedDates = $this->resolvedEventDates($issue, $issueActivities);

            foreach ($resolvedDates as $resolvedDate) {
                if ($resolvedDate->toDateString() === $asOf->toDateString()) {
                    $resolvedCount++;
                }

                if ($resolvedDate->betweenIncluded($windowStart, $asOf)) {
                    $resolvedCount30Days++;
                }
            }

            if ($status === null) {
                $statusHistoryUnavailable = true;

                continue;
            }

            if (! in_array($status, IssueStatus::activeStatusValues(), true)) {
                continue;
            }

            $persistenceCount += (int) ($finding?->scan_count ?? 0);
            $rawWeightedScore += (int) $issue->risk_weight;
            $severity = $issue->severity instanceof IssueSeverity
                ? $issue->severity->value
                : (string) $issue->severity;

            if (! array_key_exists($severity, $severityBreakdown)) {
                continue;
            }

            $severityBreakdown[$severity]++;
            $wcagLevel = $this->wcagLevel($issue->wcag_criteria);

            $ageInDays = max(0, $this->calendarDaysBetween($detectedAt, $asOf));
            $ageMultiplier = match (true) {
                $ageInDays <= 30 => self::AGE_MULTIPLIERS['under_31_days'],
                $ageInDays <= 60 => self::AGE_MULTIPLIERS['31_to_60_days'],
                $ageInDays <= 90 => self::AGE_MULTIPLIERS['61_to_90_days'],
                default => self::AGE_MULTIPLIERS['over_90_days'],
            };

            $weightedPoints += self::SEVERITY_POINTS[$severity]
                * $ageMultiplier
                * self::WCAG_MULTIPLIERS[$wcagLevel ?? 'AAA'];
        }

        $unavailableReason = match (true) {
            $pagesCount === 0 => 'no_audited_pages',
            $statusHistoryUnavailable => 'unknown_status_history',
            default => null,
        };
        $riskIndex = $unavailableReason === null
            ? (int) round(100 * ($weightedPoints / $pagesCount) / (($weightedPoints / $pagesCount) + 5))
            : null;

        return [
            'risk_index' => $riskIndex,
            'risk_band' => $riskIndex === null ? null : $this->riskBand($riskIndex),
            'risk_index_unavailable_reason' => $unavailableReason,
            'raw_weighted_score' => $statusHistoryUnavailable ? null : $rawWeightedScore,
            'audited_page_count' => $pagesCount,
            'audited_property_count' => count($auditedPagesByProperty),
            'persistence_count' => $statusHistoryUnavailable ? null : $persistenceCount,
            'severity_breakdown' => $statusHistoryUnavailable ? null : $severityBreakdown,
            'new_issue_count' => $newCount,
            'resolved_issue_count' => $statusHistoryUnavailable ? null : $resolvedCount,
            'net_issue_delta_30d' => $statusHistoryUnavailable
                ? null
                : $newCount30Days - $resolvedCount30Days,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function definition(): array
    {
        return [
            'scale_min' => 0,
            'scale_max' => 100,
            'formula' => 'round(100 × points per page ÷ (points per page + 5))',
            'severity_points' => self::SEVERITY_POINTS,
            'age_multipliers' => self::AGE_MULTIPLIERS,
            'wcag_level_multipliers' => self::WCAG_MULTIPLIERS,
            'audited_page_definition' => 'Count distinct page URLs successfully audited in any completed scan for each property as of the snapshot date. Organization totals include only properties with audited pages.',
            'issue_scope_definition' => 'Only issues whose property and page URL match the audited-page inventory are included in risk and activity metrics.',
            'age_definition' => 'Age is measured in whole calendar days from the detection date to the snapshot date.',
            'persistence_definition' => 'Sum of distinct linked scan IDs for active issues, independent of the risk index.',
            'bands' => [
                ['name' => 'Low', 'min' => 0, 'max' => 24],
                ['name' => 'Moderate', 'min' => 25, 'max' => 49],
                ['name' => 'High', 'min' => 50, 'max' => 74],
                ['name' => 'Critical', 'min' => 75, 'max' => 100],
            ],
            'raw_score_axis' => 'logarithmic',
            'raw_score_zero_handling' => 'Zero values are excluded from the raw-score plot and retained in the data table.',
            'raw_score_definition' => 'Sum of risk_weight once per active issue in the audited-page inventory, with no occurrence multiplier or page normalization.',
            'unknown_wcag_handling' => 'Unknown or missing criteria use a neutral 1.0 multiplier and do not increase or decrease the index.',
        ];
    }

    /**
     * @return array<int, array<string, true>>
     */
    private function auditedPagesByProperty(Organization|Property $entity, CarbonImmutable $asOf): array
    {
        $pages = ScanPage::withoutGlobalScopes()
            ->join('scans', 'scans.id', '=', 'scan_pages.scan_id')
            ->whereColumn('scans.agency_id', 'scan_pages.agency_id')
            ->where('scans.agency_id', $entity->agency_id)
            ->where('scans.status', ScanStatus::Completed->value)
            ->where('scan_pages.status', ScanPageStatus::Scanned->value)
            ->where(function ($query) use ($asOf): void {
                $query->where('scans.completed_at', '<=', $asOf)
                    ->orWhere(function ($fallback) use ($asOf): void {
                        $fallback->whereNull('scans.completed_at')
                            ->where('scans.updated_at', '<=', $asOf);
                    });
            })
            ->when(
                $entity instanceof Organization,
                fn ($query) => $query->where('scans.organization_id', $entity->id),
                fn ($query) => $query->where('scans.property_id', $entity->id),
            )
            ->whereNotNull('scan_pages.url')
            ->distinct()
            ->get(['scans.property_id', 'scan_pages.url']);

        return $pages
            ->groupBy('property_id')
            ->map(fn ($propertyPages): array => array_fill_keys($propertyPages->pluck('url')->all(), true))
            ->all();
    }

    private function calendarDaysBetween(CarbonImmutable $from, CarbonImmutable $to): int
    {
        return (int) CarbonImmutable::parse($from->toDateString(), 'UTC')
            ->diffInDays(CarbonImmutable::parse($to->toDateString(), 'UTC'), false);
    }

    private function eligibleScans(Organization|Property $entity, CarbonImmutable $asOf): \Illuminate\Database\Eloquent\Builder
    {
        return Scan::withoutGlobalScopes()
            ->where('agency_id', $entity->agency_id)
            ->where($entity instanceof Organization ? 'organization_id' : 'property_id', $entity->id)
            ->where('status', ScanStatus::Completed->value)
            ->where(function ($query) use ($asOf): void {
                $query->where('completed_at', '<=', $asOf)
                    ->orWhere(function ($fallback) use ($asOf): void {
                        $fallback->whereNull('completed_at')
                            ->where('updated_at', '<=', $asOf);
                    });
            });
    }

    /**
     * @return \Illuminate\Database\Eloquent\Collection<int, Issue>
     */
    private function issuesFor(Organization|Property $entity): \Illuminate\Database\Eloquent\Collection
    {
        return Issue::withoutGlobalScopes()
            ->where('agency_id', $entity->agency_id)
            ->whereNull('deleted_at')
            ->where($entity instanceof Organization ? 'organization_id' : 'property_id', $entity->id)
            ->get([
                'id',
                'property_id',
                'page_url',
                'severity',
                'status',
                'wcag_criteria',
                'risk_weight',
                'first_detected_at',
                'created_at',
                'resolved_at',
            ]);
    }

    private function detectedAt(Issue $issue, mixed $firstFindingDate): ?CarbonImmutable
    {
        $timestamps = collect([$issue->first_detected_at, $firstFindingDate, $issue->created_at])
            ->filter()
            ->map(fn ($timestamp): CarbonImmutable => CarbonImmutable::parse($timestamp));

        return $timestamps->isEmpty() ? null : $timestamps->min();
    }

    /**
     * @param  \Illuminate\Support\Collection<int, IssueActivity>  $activities
     */
    private function statusAt(Issue $issue, \Illuminate\Support\Collection $activities, CarbonImmutable $asOf): ?string
    {
        $currentStatus = $issue->status instanceof IssueStatus
            ? $issue->status->value
            : (string) $issue->status;

        if ($activities->isEmpty()) {
            if ($asOf->toDateString() >= CarbonImmutable::today()->toDateString()) {
                return $currentStatus;
            }

            if ($currentStatus === IssueStatus::Open->value) {
                return $currentStatus;
            }

            if (in_array($currentStatus, ['resolved', 'ignored', 'false_positive'], true)
                && $issue->resolved_at !== null) {
                return CarbonImmutable::instance($issue->resolved_at)->lte($asOf)
                    ? $currentStatus
                    : IssueStatus::Open->value;
            }

            return null;
        }

        $status = $activities->first()->metadata['from'] ?? IssueStatus::Open->value;

        foreach ($activities as $activity) {
            if (CarbonImmutable::instance($activity->created_at)->gt($asOf)) {
                break;
            }

            $status = $activity->metadata['to'] ?? $status;
        }

        if (! in_array($status, array_column(IssueStatus::cases(), 'value'), true)) {
            return null;
        }

        if ($asOf->toDateString() >= CarbonImmutable::today()->toDateString()
            && $status !== $currentStatus) {
            return null;
        }

        return $status;
    }

    /**
     * @param  \Illuminate\Support\Collection<int, IssueActivity>  $activities
     * @return list<CarbonImmutable>
     */
    private function resolvedEventDates(Issue $issue, \Illuminate\Support\Collection $activities): array
    {
        $dates = $activities
            ->filter(fn (IssueActivity $activity): bool => ($activity->metadata['to'] ?? null) === IssueStatus::Resolved->value)
            ->map(fn (IssueActivity $activity): CarbonImmutable => CarbonImmutable::instance($activity->created_at))
            ->values()
            ->all();

        if ($activities->isEmpty()
            && $issue->status === IssueStatus::Resolved
            && $issue->resolved_at !== null) {
            $dates[] = CarbonImmutable::instance($issue->resolved_at);
        }

        return $dates;
    }

    private function wcagLevel(?string $criteria): ?string
    {
        if ($criteria === null || ! preg_match('/^\s*(\d+\.\d+\.\d+)(?:\s+[A-Za-z]+)?\s*$/', $criteria, $matches)) {
            return null;
        }

        return $this->wcagLevels()[$matches[1]] ?? null;
    }

    /**
     * @return array<string, string>
     */
    private function wcagLevels(): array
    {
        if ($this->wcagLevels === null) {
            $criteria = json_decode(
                file_get_contents(database_path('data/wcag_criteria.json')),
                true,
                512,
                JSON_THROW_ON_ERROR,
            );
            $this->wcagLevels = collect($criteria)
                ->mapWithKeys(fn (array $criterion): array => [$criterion['criterion'] => $criterion['level']])
                ->all();
        }

        return $this->wcagLevels;
    }

    private function riskBand(int $riskIndex): string
    {
        return match (true) {
            $riskIndex < 25 => 'Low',
            $riskIndex < 50 => 'Moderate',
            $riskIndex < 75 => 'High',
            default => 'Critical',
        };
    }
}
