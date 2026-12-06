import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';

import { ClusterIssuesDialog } from '@/components/ClusterIssuesDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { useDialogFocusReturn } from '@/hooks/use-dialog-focus-return';
import { downloadCsv } from '@/lib/download-csv';

type ClusterItem = {
    cluster_name: string;
    common_component: string | null;
    priority: 'high' | 'medium' | 'low';
    severity:
        | 'critical'
        | 'high'
        | 'medium'
        | 'low'
        | 'serious'
        | 'moderate'
        | 'minor';
    wcag_categories: string[];
    recommended_fix: string;
    ai_notes: string;
    issue_ids: number[];
};

type ClusterReport = {
    id: number | null;
    status: string | null;
    clusters: ClusterItem[];
    total_clusters: number;
    open_issues_analyzed: number;
    generated_at: string | null;
    error_message: string | null;
};

const CLUSTER_HUES = [
    'border-l-blue-500',
    'border-l-emerald-500',
    'border-l-amber-500',
    'border-l-red-500',
    'border-l-violet-500',
    'border-l-pink-500',
    'border-l-cyan-500',
    'border-l-lime-500',
    'border-l-orange-500',
    'border-l-indigo-500',
] as const;

const PRIORITY_ORDER: string[] = ['high', 'medium', 'low'];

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
        case 'high':
        case 'serious':
            return 'default';
        case 'medium':
        case 'moderate':
            return 'secondary';
        default:
            return 'outline';
    }
}

function priorityVariant(
    p: string,
): 'default' | 'secondary' | 'destructive' | 'outline' {
    switch (p) {
        case 'high':
            return 'destructive';
        case 'medium':
            return 'default';
        default:
            return 'secondary';
    }
}

export type IssueClusterPanelProps = {
    propertyId: number;
};

export function IssueClusterPanel({ propertyId }: IssueClusterPanelProps) {
    const [report, setReport] = useState<ClusterReport | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [exportError, setExportError] = useState<string | null>(null);
    const [generating, setGenerating] = useState(false);
    const [selectedCluster, setSelectedCluster] = useState<{
        name: string;
        index: number;
        reportId: number;
        issueCount: number;
    } | null>(null);
    const { rememberOpener, restoreFocus } = useDialogFocusReturn();
    const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const isInProgress =
        report?.status === 'pending' || report?.status === 'processing';
    const hasResult = report?.status === 'completed';
    const hasFailed = report?.status === 'failed';
    const hasNoData = report !== null && report.status === null;
    const clustersByPriority = Object.groupBy(
        (report?.clusters ?? []).map((cluster, index) => ({ cluster, index })),
        ({ cluster }) => cluster.priority,
    );

    const fetchReport = useCallback(
        async (signal?: AbortSignal) => {
            const res = await fetch(
                `/api/properties/${propertyId}/issue-clusters`,
                {
                    headers: { Accept: 'application/json' },
                    signal,
                },
            );
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json() as Promise<ClusterReport>;
        },
        [propertyId],
    );

    useEffect(() => {
        const ctrl = new AbortController();
        setLoadError(null);

        fetchReport(ctrl.signal)
            .then(setReport)
            .catch((err: unknown) => {
                if (err instanceof Error && err.name !== 'AbortError') {
                    setLoadError('Failed to load cluster data.');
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
                `/api/properties/${propertyId}/issue-clusters/generate`,
                {
                    method: 'POST',
                    headers: {
                        Accept: 'application/json',
                        'X-CSRF-TOKEN': getCsrfToken(),
                    },
                },
            );

            if (!res.ok) throw new Error(`HTTP ${res.status}`);

            const pending = (await res.json()) as ClusterReport;
            setReport(pending);
        } catch {
            setLoadError('Failed to start clustering. Please try again.');
        } finally {
            setGenerating(false);
        }
    }

    function handleExport() {
        if (!report || !hasResult) return;

        setExportError(null);
        try {
            const rows = [
                [
                    'Cluster',
                    'Component',
                    'Priority',
                    'Severity',
                    'WCAG categories',
                    'Recommended fix',
                    'Notes',
                    'Issue count',
                    'Issue IDs',
                    'Generated at',
                    'Clusters',
                    'Issues analysed',
                ],
                ...Object.entries(clustersByPriority)
                    .toSorted(
                        ([a], [b]) =>
                            PRIORITY_ORDER.indexOf(a) -
                            PRIORITY_ORDER.indexOf(b),
                    )
                    .flatMap(([, clusters]) =>
                        clusters.map(({ cluster }) => [
                            cluster.cluster_name,
                            cluster.common_component,
                            cluster.priority,
                            cluster.severity,
                            cluster.wcag_categories.join(', '),
                            cluster.recommended_fix,
                            cluster.ai_notes,
                            cluster.issue_ids.length,
                            cluster.issue_ids.join(', '),
                            report.generated_at,
                            report.total_clusters,
                            report.open_issues_analyzed,
                        ]),
                    ),
            ];
            downloadCsv(
                rows,
                `issue-clusters-property-${propertyId}-report-${report.id}.csv`,
            );
        } catch {
            setExportError(
                'Could not export issue clusters. Please try again.',
            );
        }
    }

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h3 className="mb-4">Issue Clusters</h3>
                    {hasResult && report.generated_at && (
                        <p className="mb-4">
                            {report.total_clusters} clusters &middot;{' '}
                            {report.open_issues_analyzed} issues analysed
                            &middot;{' '}
                            {new Date(report.generated_at).toLocaleDateString()}
                        </p>
                    )}
                </div>

                <div className="flex flex-wrap gap-2">
                    {hasResult && report.clusters.length > 0 && (
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={handleExport}
                        >
                            Export Issue Clusters CSV
                        </Button>
                    )}
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={handleGenerate}
                        disabled={generating || isInProgress}
                    >
                        {generating || isInProgress ? (
                            <Spinner className="mr-1.5 h-3.5 w-3.5" />
                        ) : hasResult ? (
                            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                        ) : (
                            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        {hasResult ? 'Regenerate' : 'Generate Clusters'}
                    </Button>
                </div>
            </div>

            <p role="status" className="sr-only">
                {generating || isInProgress
                    ? 'Analysing your open issues.'
                    : hasResult && report.clusters.length > 0
                      ? 'Issue clusters are ready to export.'
                      : ''}
            </p>
            {loadError && (
                <p className="text-sm text-destructive">{loadError}</p>
            )}
            {exportError && (
                <p role="alert" className="text-sm text-destructive">
                    {exportError}
                </p>
            )}

            {hasFailed && (
                <p className="text-sm text-destructive">
                    Clustering failed: {report.error_message ?? 'Unknown error'}
                </p>
            )}

            {isInProgress && (
                <div className="space-y-3">
                    {Array.from({ length: 3 }).map((_, i) => (
                        <Skeleton key={i} className="h-24 w-full rounded" />
                    ))}
                    <p className="animate-pulse text-xs text-muted-foreground">
                        Analysing your open issues&hellip;
                    </p>
                </div>
            )}

            {hasNoData && !loadError && (
                <p className="text-sm">
                    No clusters generated yet. Click &ldquo;Generate
                    Clusters&rdquo; to start.
                </p>
            )}

            {hasResult && report.clusters.length > 0 && (
                <div className="@container space-y-6">
                    {Object.entries(clustersByPriority)
                        .toSorted(
                            ([a], [b]) =>
                                PRIORITY_ORDER.indexOf(a) -
                                PRIORITY_ORDER.indexOf(b),
                        )
                        .map(([priority, clusters]) => (
                            <section
                                key={priority}
                                className="grid grid-cols-1 gap-4 @2xl:grid-cols-2 @4xl:grid-cols-3 @5xl:grid-cols-3"
                            >
                                <h4 className="col-span-full font-semibold capitalize">
                                    {priority} priority
                                </h4>
                                {clusters.map(({ cluster, index }) => (
                                    <article
                                        key={index}
                                        className={`flex min-w-0 flex-col rounded border bg-card p-4 [overflow-wrap:anywhere] text-card-foreground`}
                                    >
                                        <div className="flex flex-col items-start gap-2">
                                            <div className="mb-4 flex items-center gap-2">
                                                <Badge
                                                    variant={severityVariant(
                                                        cluster.severity,
                                                    )}
                                                >
                                                    {cluster.severity}
                                                </Badge>
                                                <Badge
                                                    variant={priorityVariant(
                                                        cluster.priority,
                                                    )}
                                                >
                                                    {cluster.priority} priority
                                                </Badge>
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <h5 className="mb-4 border-b-1 pb-4 text-[18px] font-bold">
                                                    {cluster.cluster_name}
                                                </h5>
                                                {cluster.common_component && (
                                                    <p className="mb-4 border-b-1 pb-4">
                                                        {
                                                            cluster.common_component
                                                        }
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        {cluster.recommended_fix && (
                                            <p className="mt-2">
                                                <span className="mb-4 font-bold">
                                                    Fix:{' '}
                                                </span>
                                                {cluster.recommended_fix}
                                            </p>
                                        )}

                                        {cluster.ai_notes && (
                                            <div className="my-4">
                                                <p className="mb-4 font-bold">
                                                    Notes:{' '}
                                                </p>
                                                <p className="italic">
                                                    {cluster.ai_notes}
                                                </p>
                                            </div>
                                        )}

                                        {cluster.wcag_categories.length > 0 && (
                                            <div className="my-4 flex flex-wrap gap-4">
                                                {cluster.wcag_categories.map(
                                                    (cat) => (
                                                        <span
                                                            key={cat}
                                                            className="my-4 inline-flex items-center rounded bg-muted p-2 text-[14px]"
                                                        >
                                                            WCAG {cat}
                                                        </span>
                                                    ),
                                                )}
                                            </div>
                                        )}

                                        <p className="mb-4 text-[16px] text-muted-foreground">
                                            <span className="mb-4 font-bold">
                                                Issue Count:{' '}
                                            </span>
                                            {cluster.issue_ids.length}
                                        </p>
                                        {report.id !== null && (
                                            <Button
                                                type="button"
                                                variant="link"
                                                className="mt-auto self-start bg-foreground px-0 text-background"
                                                aria-label={`View issues in ${cluster.cluster_name}`}
                                                onClick={(event) => {
                                                    rememberOpener(
                                                        event.currentTarget,
                                                    );
                                                    if (report.id === null)
                                                        return;
                                                    setSelectedCluster({
                                                        name: cluster.cluster_name,
                                                        index,
                                                        reportId: report.id,
                                                        issueCount: new Set(
                                                            cluster.issue_ids,
                                                        ).size,
                                                    });
                                                }}
                                            >
                                                View issues
                                            </Button>
                                        )}
                                    </article>
                                ))}
                            </section>
                        ))}
                </div>
            )}
            <ClusterIssuesDialog
                propertyId={propertyId}
                selection={selectedCluster}
                onClose={() => setSelectedCluster(null)}
                restoreFocus={restoreFocus}
            />
        </div>
    );
}
