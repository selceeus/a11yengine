import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    RefreshCw,
    ShieldAlert,
    Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { downloadCsv } from '@/lib/download-csv';

type PriorityItem = {
    rank: number;
    issue_id: number;
    title: string;
    rule_key: string;
    severity: 'critical' | 'serious' | 'moderate' | 'minor';
    risk_reduction_score: number;
    ease_of_remediation: 'easy' | 'moderate' | 'complex';
    user_impact: 'high' | 'medium' | 'low';
    compliance_importance: 'high' | 'medium' | 'low';
    affected_pages: number;
    affected_page_urls: string[];
    quick_win: boolean;
    rationale: string;
};

type AdvisoryReport = {
    id: number | null;
    status: 'pending' | 'processing' | 'completed' | 'failed' | null;
    priorities: PriorityItem[];
    total_recommendations: number;
    issues_analyzed: number;
    generated_at: string | null;
    error_message: string | null;
};

type RenderablePriorityItem = PriorityItem & { renderKey: string };

export type RiskPrioritySummary = Pick<
    AdvisoryReport,
    | 'id'
    | 'status'
    | 'total_recommendations'
    | 'issues_analyzed'
    | 'generated_at'
>;

type SortKey = keyof Pick<
    PriorityItem,
    | 'rank'
    | 'risk_reduction_score'
    | 'affected_pages'
    | 'severity'
    | 'ease_of_remediation'
>;
type SortDir = 'asc' | 'desc';

function getCsrfToken(): string {
    return (
        (
            document.head.querySelector(
                'meta[name="csrf-token"]',
            ) as HTMLMetaElement | null
        )?.content ?? ''
    );
}

function severityVariant(
    s: string,
): 'default' | 'secondary' | 'destructive' | 'outline' {
    switch (s) {
        case 'critical':
            return 'destructive';
        case 'serious':
            return 'default';
        case 'moderate':
            return 'secondary';
        default:
            return 'outline';
    }
}

function easeVariant(
    e: string,
): 'default' | 'secondary' | 'destructive' | 'outline' {
    switch (e) {
        case 'easy':
            return 'default';
        case 'moderate':
            return 'secondary';
        default:
            return 'destructive';
    }
}

function impactVariant(v: string): 'default' | 'secondary' | 'outline' {
    switch (v) {
        case 'high':
            return 'default';
        case 'medium':
            return 'secondary';
        default:
            return 'outline';
    }
}

function riskBarColor(score: number): string {
    if (score >= 70) return 'bg-red-500 dark:bg-red-400';
    if (score >= 40) return 'bg-orange-700 dark:bg-orange-400';
    return 'bg-green-700 dark:bg-green-400';
}

const SORT_ORDER: Record<
    'critical' | 'serious' | 'moderate' | 'minor',
    number
> = {
    critical: 4,
    serious: 3,
    moderate: 2,
    minor: 1,
};

const EASE_ORDER: Record<'easy' | 'moderate' | 'complex', number> = {
    easy: 3,
    moderate: 2,
    complex: 1,
};

function sortItems(
    items: RenderablePriorityItem[],
    key: SortKey,
    dir: SortDir,
): RenderablePriorityItem[] {
    return [...items].sort((a, b) => {
        let aVal: number;
        let bVal: number;

        if (key === 'severity') {
            aVal = SORT_ORDER[a.severity] ?? 0;
            bVal = SORT_ORDER[b.severity] ?? 0;
        } else if (key === 'ease_of_remediation') {
            aVal = EASE_ORDER[a.ease_of_remediation] ?? 0;
            bVal = EASE_ORDER[b.ease_of_remediation] ?? 0;
        } else {
            aVal = a[key] as number;
            bVal = b[key] as number;
        }

        return dir === 'asc' ? aVal - bVal : bVal - aVal;
    });
}

export type RiskPriorityPanelProps = {
    propertyId: number;
    onPrioritiesChange?: (priorities: PriorityItem[]) => void;
    onReportChange?: (propertyId: number, report: RiskPrioritySummary) => void;
};

export function RiskPriorityPanel({
    propertyId,
    onPrioritiesChange,
    onReportChange,
}: RiskPriorityPanelProps) {
    const [report, setReport] = useState<AdvisoryReport | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [exportError, setExportError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [generating, setGenerating] = useState(false);
    const [sortKey, setSortKey] = useState<SortKey>('rank');
    const [sortDir, setSortDir] = useState<SortDir>('asc');
    const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const isInProgress =
        report?.status === 'pending' || report?.status === 'processing';
    const hasResult = report?.status === 'completed';
    const hasFailed = report?.status === 'failed';
    const hasNoData = report !== null && report.status === null;

    useEffect(() => {
        onPrioritiesChange?.(
            report?.status === 'completed' ? report.priorities : [],
        );
    }, [onPrioritiesChange, report]);

    useEffect(() => {
        if (!report) {
            return;
        }

        onReportChange?.(propertyId, {
            id: report.id,
            status: report.status,
            total_recommendations: report.total_recommendations,
            issues_analyzed: report.issues_analyzed,
            generated_at: report.generated_at,
        });
    }, [onReportChange, propertyId, report]);

    const fetchReport = useCallback(
        async (signal?: AbortSignal) => {
            const res = await fetch(
                `/api/properties/${propertyId}/risk-advisory`,
                {
                    headers: { Accept: 'application/json' },
                    signal,
                },
            );
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json() as Promise<AdvisoryReport>;
        },
        [propertyId],
    );

    useEffect(() => {
        const ctrl = new AbortController();
        setLoadError(null);
        setLoading(true);

        fetchReport(ctrl.signal)
            .then(setReport)
            .catch((err: unknown) => {
                if (err instanceof Error && err.name !== 'AbortError') {
                    setLoadError('Failed to load risk advisory data.');
                }
            })
            .finally(() => {
                if (!ctrl.signal.aborted) {
                    setLoading(false);
                }
            });

        return () => ctrl.abort();
    }, [fetchReport]);

    useEffect(() => {
        if (pollRef.current) {
            clearInterval(pollRef.current);
            pollRef.current = null;
        }

        if (!isInProgress) return;

        pollRef.current = setInterval(() => {
            fetchReport()
                .then(setReport)
                .catch(() => {
                    // silent poll failure
                });
        }, 3000);

        return () => {
            if (pollRef.current) {
                clearInterval(pollRef.current);
            }
        };
    }, [isInProgress, fetchReport]);

    async function handleGenerate() {
        setGenerating(true);
        setLoadError(null);

        try {
            const res = await fetch(
                `/api/properties/${propertyId}/risk-advisory/generate`,
                {
                    method: 'POST',
                    headers: {
                        Accept: 'application/json',
                        'X-CSRF-TOKEN': getCsrfToken(),
                    },
                },
            );

            if (!res.ok) throw new Error(`HTTP ${res.status}`);

            const pending = (await res.json()) as AdvisoryReport;
            setReport(pending);
        } catch {
            setLoadError(
                'Failed to start risk advisory generation. Please try again.',
            );
        } finally {
            setGenerating(false);
        }
    }

    function handleSort(key: SortKey) {
        if (key === sortKey) {
            setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
        } else {
            setSortKey(key);
            setSortDir('asc');
        }
    }

    function SortIcon({ col }: { col: SortKey }) {
        if (col !== sortKey)
            return (
                <ArrowUpDown
                    aria-hidden="true"
                    className="ml-1 inline h-3 w-3 text-muted-foreground/50"
                />
            );
        return sortDir === 'asc' ? (
            <ArrowUp
                aria-hidden="true"
                className="ml-1 inline h-4 w-4 text-primary"
            />
        ) : (
            <ArrowDown
                aria-hidden="true"
                className="ml-1 inline h-4 w-4 text-primary"
            />
        );
    }

    const prioritiesWithKeys: RenderablePriorityItem[] = hasResult
        ? report.priorities.map((item, sourceIndex) => ({
              ...item,
              renderKey: `${report.id}:${sourceIndex}`,
          }))
        : [];
    const sortedPriorities = sortItems(prioritiesWithKeys, sortKey, sortDir);
    const topPriorities = [...prioritiesWithKeys]
        .sort((a, b) => a.rank - b.rank)
        .slice(0, 3);

    function handleExport() {
        if (!report || !hasResult) return;

        setExportError(null);
        try {
            downloadCsv(
                [
                    [
                        'Rank',
                        'Issue ID',
                        'Issue',
                        'Rule',
                        'Severity',
                        'Risk reduction',
                        'Ease',
                        'Impact',
                        'Compliance',
                        'Pages',
                        'Affected page URLs',
                        'Quick win',
                        'Rationale',
                        'Generated at',
                        'Recommendations',
                        'Issues analysed',
                    ],
                    ...sortedPriorities.map((item) => [
                        item.rank,
                        item.issue_id,
                        item.title,
                        item.rule_key,
                        item.severity,
                        item.risk_reduction_score,
                        item.ease_of_remediation,
                        item.user_impact,
                        item.compliance_importance,
                        item.affected_pages,
                        item.affected_page_urls.join('\n'),
                        item.quick_win ? 'Yes' : 'No',
                        item.rationale,
                        report.generated_at,
                        report.total_recommendations,
                        report.issues_analyzed,
                    ]),
                ],
                `risk-advisory-property-${propertyId}-report-${report.id}.csv`,
            );
        } catch {
            setExportError(
                'Could not export risk priorities. Please try again.',
            );
        }
    }

    return (
        <div className="min-w-0 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h3 className="mb-2 text-base font-semibold">
                        Risk Priorities
                    </h3>
                    {hasResult && report.generated_at && (
                        <p className="text-sm text-muted-foreground">
                            {report.total_recommendations} recommendations
                            &middot; {report.issues_analyzed} issues analysed
                            &middot;{' '}
                            {new Intl.DateTimeFormat(undefined, {
                                dateStyle: 'medium',
                            }).format(new Date(report.generated_at))}
                        </p>
                    )}
                </div>

                <div className="flex flex-wrap gap-2">
                    {hasResult && report.priorities.length > 0 && (
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={handleExport}
                            disabled={generating}
                        >
                            Export Risk Priorities CSV
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={handleGenerate}
                        disabled={generating || isInProgress}
                    >
                        {generating || isInProgress ? (
                            <Spinner
                                aria-hidden="true"
                                className="mr-1.5 h-3.5 w-3.5"
                            />
                        ) : hasResult ? (
                            <RefreshCw
                                aria-hidden="true"
                                className="mr-1.5 h-3.5 w-3.5"
                            />
                        ) : (
                            <Sparkles
                                aria-hidden="true"
                                className="mr-1.5 h-3.5 w-3.5"
                            />
                        )}
                        {hasResult ? 'Regenerate' : 'Generate Priorities'}
                    </Button>
                </div>
            </div>

            <p role="status" className="sr-only">
                {loading
                    ? 'Loading risk priorities…'
                    : generating || isInProgress
                      ? 'Analysing and ranking your open issues.'
                      : hasFailed
                        ? 'Risk priority analysis failed.'
                        : hasNoData
                          ? 'No risk advisory has been generated.'
                          : hasResult && report.priorities.length === 0
                            ? 'No open issues found to prioritise.'
                            : hasResult
                              ? 'Risk priorities are ready.'
                              : ''}
            </p>
            {loadError && (
                <p role="alert" className="text-sm text-destructive">
                    {loadError}
                </p>
            )}
            {exportError && (
                <p role="alert" className="text-sm text-destructive">
                    {exportError}
                </p>
            )}

            {hasFailed && (
                <p className="text-sm text-destructive">
                    Analysis failed: {report.error_message ?? 'Unknown error'}
                </p>
            )}

            {isInProgress && (
                <div className="space-y-3">
                    {Array.from({ length: 5 }).map((_, i) => (
                        <Skeleton key={i} className="h-12 w-full" />
                    ))}
                    <p className="text-xs text-muted-foreground">
                        Analysing and ranking your open issues&hellip;
                    </p>
                </div>
            )}

            {hasNoData && !loadError && (
                <div className="flex flex-col items-center gap-2 py-8 text-center">
                    <ShieldAlert
                        aria-hidden="true"
                        className="h-8 w-8 text-muted-foreground/50"
                    />
                    <p className="text-sm">
                        No risk advisory generated yet. Click &ldquo;Generate
                        Priorities&rdquo; to start.
                    </p>
                </div>
            )}

            {hasResult && report.priorities.length === 0 && (
                <p className="text-sm">No open issues found to prioritise.</p>
            )}

            {topPriorities.length > 0 && (
                <section aria-labelledby="top-risk-priorities-heading">
                    <h4
                        id="top-risk-priorities-heading"
                        className="mb-3 text-sm font-semibold"
                    >
                        Start with these
                    </h4>
                    <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                        {topPriorities.map((item) => (
                            <li
                                key={item.renderKey}
                                className="min-w-0 rounded border p-4"
                            >
                                <div className="mb-2 flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-semibold tabular-nums">
                                        #{item.rank}
                                    </span>
                                    <Badge
                                        variant={severityVariant(item.severity)}
                                        className="capitalize"
                                    >
                                        {item.severity}
                                    </Badge>
                                    {item.quick_win && (
                                        <Badge variant="outline">
                                            Quick win
                                        </Badge>
                                    )}
                                </div>
                                <h5 className="font-semibold break-words">
                                    {item.title}
                                </h5>
                                <p className="mt-1 text-xs break-words text-muted-foreground">
                                    {item.rule_key}
                                </p>
                                <p className="mt-3 text-sm">{item.rationale}</p>
                                <p className="mt-3 text-xs text-muted-foreground">
                                    Risk reduction score:{' '}
                                    <span className="font-medium text-foreground tabular-nums">
                                        {item.risk_reduction_score}
                                    </span>
                                    <span aria-hidden="true"> · </span>
                                    {item.affected_pages}{' '}
                                    {item.affected_pages === 1
                                        ? 'page affected'
                                        : 'pages affected'}
                                </p>
                            </li>
                        ))}
                    </ol>
                </section>
            )}

            {hasResult && report.priorities.length > 0 && (
                <div
                    role="region"
                    aria-label="All risk priorities"
                    tabIndex={0}
                    className="max-w-full overflow-x-auto rounded border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                    <table className="w-full min-w-[900px]">
                        <caption className="sr-only">
                            All risk priorities, ranked by recommendation order.
                        </caption>
                        <thead className="border-b bg-muted/50">
                            <tr className="text-muted-foreground">
                                <th
                                    scope="col"
                                    className="px-3 py-2.5 text-center font-medium"
                                    aria-sort={
                                        sortKey === 'rank'
                                            ? sortDir === 'asc'
                                                ? 'ascending'
                                                : 'descending'
                                            : undefined
                                    }
                                >
                                    <button
                                        type="button"
                                        onClick={() => handleSort('rank')}
                                    >
                                        Rank <SortIcon col="rank" />
                                    </button>
                                </th>
                                <th
                                    scope="col"
                                    className="px-3 py-2.5 text-left font-medium"
                                >
                                    Issue
                                </th>
                                <th
                                    scope="col"
                                    className="px-3 py-2.5 text-center font-medium"
                                    aria-sort={
                                        sortKey === 'severity'
                                            ? sortDir === 'asc'
                                                ? 'ascending'
                                                : 'descending'
                                            : undefined
                                    }
                                >
                                    <button
                                        type="button"
                                        onClick={() => handleSort('severity')}
                                    >
                                        Severity <SortIcon col="severity" />
                                    </button>
                                </th>
                                <th
                                    scope="col"
                                    className="px-3 py-2.5 text-center font-medium"
                                    aria-sort={
                                        sortKey === 'risk_reduction_score'
                                            ? sortDir === 'asc'
                                                ? 'ascending'
                                                : 'descending'
                                            : undefined
                                    }
                                >
                                    <button
                                        type="button"
                                        onClick={() =>
                                            handleSort('risk_reduction_score')
                                        }
                                    >
                                        Risk Reduction{' '}
                                        <SortIcon col="risk_reduction_score" />
                                    </button>
                                </th>
                                <th
                                    scope="col"
                                    className="px-3 py-2.5 text-center font-medium"
                                    aria-sort={
                                        sortKey === 'ease_of_remediation'
                                            ? sortDir === 'asc'
                                                ? 'ascending'
                                                : 'descending'
                                            : undefined
                                    }
                                >
                                    <button
                                        type="button"
                                        onClick={() =>
                                            handleSort('ease_of_remediation')
                                        }
                                    >
                                        Ease{' '}
                                        <SortIcon col="ease_of_remediation" />
                                    </button>
                                </th>
                                <th
                                    scope="col"
                                    className="px-3 py-2.5 text-center font-medium"
                                >
                                    Impact
                                </th>
                                <th
                                    scope="col"
                                    className="px-3 py-2.5 text-center font-medium"
                                >
                                    Compliance
                                </th>
                                <th
                                    scope="col"
                                    className="px-3 py-2.5 text-center font-medium"
                                    aria-sort={
                                        sortKey === 'affected_pages'
                                            ? sortDir === 'asc'
                                                ? 'ascending'
                                                : 'descending'
                                            : undefined
                                    }
                                >
                                    <button
                                        type="button"
                                        onClick={() =>
                                            handleSort('affected_pages')
                                        }
                                    >
                                        Pages <SortIcon col="affected_pages" />
                                    </button>
                                </th>
                                <th
                                    scope="col"
                                    className="px-3 py-2.5 text-center font-medium"
                                >
                                    Quick Win
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {sortedPriorities.map((item) => (
                                <tr key={item.renderKey}>
                                    <td className="px-3 py-2.5 text-center text-muted-foreground tabular-nums">
                                        {item.rank}
                                    </td>
                                    <th
                                        scope="row"
                                        className="px-4 py-4 text-left font-normal"
                                    >
                                        <p className="font-bold text-foreground">
                                            {item.title}
                                        </p>
                                        <code className="text-[14px]">
                                            {item.rule_key}
                                        </code>
                                        <div className="my-2 italic">
                                            {item.rationale}
                                        </div>
                                    </th>
                                    <td className="px-3 py-2.5 text-center">
                                        <Badge
                                            variant={severityVariant(
                                                item.severity,
                                            )}
                                            className="text-[14px] capitalize"
                                        >
                                            {item.severity}
                                        </Badge>
                                    </td>
                                    <td className="px-3 py-2.5 text-center">
                                        <div className="flex items-center justify-center gap-2">
                                            <div className="h-2 w-20 overflow-hidden bg-muted">
                                                <div
                                                    className={`h-full rounded-full ${riskBarColor(item.risk_reduction_score)}`}
                                                    style={{
                                                        width: `${item.risk_reduction_score}%`,
                                                    }}
                                                />
                                            </div>
                                            <span className="w-6 text-right tabular-nums">
                                                {item.risk_reduction_score}
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-3 py-2.5 text-center">
                                        <Badge
                                            variant={easeVariant(
                                                item.ease_of_remediation,
                                            )}
                                            className="text-[10px] capitalize"
                                        >
                                            {item.ease_of_remediation}
                                        </Badge>
                                    </td>
                                    <td className="px-3 py-2.5 text-center">
                                        <Badge
                                            variant={impactVariant(
                                                item.user_impact,
                                            )}
                                            className="text-[10px] capitalize"
                                        >
                                            {item.user_impact}
                                        </Badge>
                                    </td>
                                    <td className="px-3 py-2.5 text-center">
                                        <Badge
                                            variant={impactVariant(
                                                item.compliance_importance,
                                            )}
                                            className="text-[10px] capitalize"
                                        >
                                            {item.compliance_importance}
                                        </Badge>
                                    </td>
                                    <td className="px-3 py-2.5 text-center text-muted-foreground tabular-nums">
                                        {item.affected_pages}
                                    </td>
                                    <td className="px-3 py-2.5 text-center">
                                        {item.quick_win ? (
                                            <Badge variant="outline">
                                                Quick win
                                            </Badge>
                                        ) : (
                                            <span className="text-muted-foreground">
                                                —
                                            </span>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
