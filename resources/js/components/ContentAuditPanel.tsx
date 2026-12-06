import { useCallback, useEffect, useRef, useState } from 'react';
import {
    BookOpenCheck,
    BookText,
    ChevronUp,
    ChevronDown,
    Clock,
    Copy,
    FileText,
    RefreshCw,
    Sparkles,
    Terminal,
    UserPen,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { downloadCsv } from '@/lib/download-csv';

type ReadingMetric = {
    page_url: string;
    reading_level: string;
    reading_time: string;
    reading_time_seconds: number;
    word_count: number;
    flesch_score: number | null;
};

type ContentIssue = {
    page_url: string;
    issue_id: number | null;
    rule_key: string;
    category:
        | 'link_text'
        | 'alt_text'
        | 'heading_structure'
        | 'form_label'
        | 'readability';
    issue_type: string;
    element_html: string | null;
    current_text: string | null;
    issue: string;
    suggestion: string;
    suggested_alt_text: string | null;
    severity: 'critical' | 'serious' | 'moderate' | 'minor';
    wcag_criteria: string | null;
    writer_note: string | null;
    developer_note: string | null;
};

type ContentAuditReport = {
    id: number | null;
    status: string | null;
    content_issues: ContentIssue[];
    total_issues: number;
    pages_analyzed: number;
    reading_metrics: ReadingMetric[];
    avg_reading_level: string | null;
    avg_reading_time_seconds: number | null;
    generated_at: string | null;
    error_message: string | null;
};

type CategoryFilter = 'all' | ContentIssue['category'];

const CATEGORIES: { key: CategoryFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'link_text', label: 'Links' },
    { key: 'alt_text', label: 'Images' },
    { key: 'heading_structure', label: 'Headings' },
    { key: 'form_label', label: 'Forms' },
    { key: 'readability', label: 'Readability' },
];

function getCsrfToken(): string {
    return (
        (
            document.head.querySelector(
                'meta[name="csrf-token"]',
            ) as HTMLMetaElement | null
        )?.content ?? ''
    );
}

function formatReadingTime(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins > 0 && secs > 0) return `${mins} min ${secs} sec`;
    if (mins > 0) return `${mins} min`;
    return `${secs} sec`;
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

export type ContentAuditPanelProps = {
    propertyId: number;
};

export function ContentAuditPanel({ propertyId }: ContentAuditPanelProps) {
    const [report, setReport] = useState<ContentAuditReport | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [exportError, setExportError] = useState<string | null>(null);
    const [generating, setGenerating] = useState(false);
    const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');
    const [expandedIssue, setExpandedIssue] = useState<number | null>(null);
    const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
    const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const isInProgress =
        report?.status === 'pending' || report?.status === 'processing';
    const hasResult = report?.status === 'completed';
    const hasFailed = report?.status === 'failed';

    const fetchReport = useCallback(
        async (signal?: AbortSignal) => {
            const res = await fetch(
                `/api/properties/${propertyId}/content-audit`,
                {
                    headers: { Accept: 'application/json' },
                    signal,
                },
            );
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json() as Promise<ContentAuditReport>;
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
                    setLoadError('Failed to load content audit data.');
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
                `/api/properties/${propertyId}/content-audit/generate`,
                {
                    method: 'POST',
                    headers: {
                        Accept: 'application/json',
                        'X-CSRF-TOKEN': getCsrfToken(),
                    },
                },
            );

            if (!res.ok) throw new Error(`HTTP ${res.status}`);

            const pending = (await res.json()) as ContentAuditReport;
            setReport(pending);
        } catch {
            setLoadError('Failed to start content audit. Please try again.');
        } finally {
            setGenerating(false);
        }
    }

    async function handleCopy(text: string, index: number) {
        await navigator.clipboard.writeText(text);
        setCopiedIndex(index);
        setTimeout(() => setCopiedIndex(null), 2000);
    }

    function handleExport() {
        if (!report || !hasResult) return;

        setExportError(null);
        try {
            const categoryLabels = new Map(
                CATEGORIES.map((cat) => [cat.key, cat.label]),
            );
            const metricsByPage = new Map(
                (report.reading_metrics ?? []).map((metric) => [
                    metric.page_url,
                    metric,
                ]),
            );

            downloadCsv(
                [
                    [
                        'Page URL',
                        'Category',
                        'Severity',
                        'Issue type',
                        'Issue',
                        'Rule',
                        'WCAG criteria',
                        'Issue ID',
                        'Current text',
                        'Element HTML',
                        'Suggestion',
                        'Suggested alt text',
                        'Writer note',
                        'Developer note',
                        'Reading level',
                        'Reading time',
                        'Word count',
                        'Flesch score',
                        'Generated at',
                        'Total issues',
                        'Pages analysed',
                    ],
                    ...report.content_issues.map((issue) => {
                        const metric = metricsByPage.get(issue.page_url);

                        return [
                            issue.page_url,
                            categoryLabels.get(issue.category) ??
                                issue.category,
                            issue.severity,
                            issue.issue_type,
                            issue.issue,
                            issue.rule_key,
                            issue.wcag_criteria,
                            issue.issue_id,
                            issue.current_text,
                            issue.element_html,
                            issue.suggestion,
                            issue.suggested_alt_text,
                            issue.writer_note,
                            issue.developer_note,
                            metric?.reading_level ?? null,
                            metric?.reading_time ?? null,
                            metric?.word_count ?? null,
                            metric?.flesch_score != null
                                ? Math.round(metric.flesch_score)
                                : null,
                            report.generated_at,
                            report.total_issues,
                            report.pages_analyzed,
                        ];
                    }),
                ],
                `content-audit-property-${propertyId}-report-${report.id}.csv`,
            );
        } catch {
            setExportError(
                'Could not export the content audit. Please try again.',
            );
        }
    }

    const filteredIssues =
        hasResult && report.content_issues
            ? activeCategory === 'all'
                ? report.content_issues
                : report.content_issues.filter(
                      (i) => i.category === activeCategory,
                  )
            : [];

    // Group filtered issues by page_url
    const issuesByPage = filteredIssues.reduce<Record<string, ContentIssue[]>>(
        (acc, issue) => {
            (acc[issue.page_url] ??= []).push(issue);
            return acc;
        },
        {},
    );

    return (
        <div className="space-y-4">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h3 className="mb-4">Content Audit</h3>
                    {hasResult && report.generated_at && (
                        <p className="mb-4">
                            {report.total_issues} issues &middot;{' '}
                            {report.pages_analyzed} pages analysed
                            {report.avg_reading_level && (
                                <> &middot; {report.avg_reading_level}</>
                            )}
                            {report.avg_reading_time_seconds != null && (
                                <>
                                    {' '}
                                    &middot; ~
                                    {formatReadingTime(
                                        report.avg_reading_time_seconds,
                                    )}{' '}
                                    avg read
                                </>
                            )}{' '}
                            &middot;{' '}
                            {new Date(report.generated_at).toLocaleDateString()}
                        </p>
                    )}
                </div>

                <div className="flex flex-wrap gap-2">
                    {hasResult && report.content_issues.length > 0 && (
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={handleExport}
                            disabled={generating}
                        >
                            Export Content Audit CSV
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
                        {hasResult ? 'Regenerate' : 'Generate Audit'}
                    </Button>
                </div>
            </div>

            <p role="status" className="sr-only">
                {generating || isInProgress
                    ? 'Analysing page content.'
                    : hasResult && report.content_issues.length > 0
                      ? 'Content audit is ready to export.'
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
                    Audit failed: {report.error_message ?? 'Unknown error'}
                </p>
            )}

            {/* Skeleton while processing */}
            {isInProgress && (
                <div className="space-y-3">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton
                            key={i}
                            className="h-16 w-full animate-pulse rounded"
                        />
                    ))}
                    <p className="text-center text-xs text-muted-foreground">
                        Analysing page content&hellip;
                    </p>
                </div>
            )}

            {/* Empty / no data */}
            {!isInProgress && report !== null && report.status === null && (
                <div className="flex flex-col items-center gap-3 py-10 text-center text-muted-foreground">
                    <FileText className="h-8 w-8 opacity-40" />
                    <p className="text-sm">
                        No content audit yet. Click "Generate Audit" to start.
                    </p>
                </div>
            )}

            {/* Results */}
            {hasResult && (
                <>
                    {/* Category filter tabs */}
                    <div className="flex flex-wrap gap-2">
                        {CATEGORIES.map((cat) => {
                            const count =
                                cat.key === 'all'
                                    ? report.content_issues.length
                                    : report.content_issues.filter(
                                          (i) => i.category === cat.key,
                                      ).length;
                            return (
                                <button
                                    key={cat.key}
                                    onClick={() => setActiveCategory(cat.key)}
                                    aria-pressed={activeCategory === cat.key}
                                    className={`mb-4 rounded px-3 py-1 font-medium transition-colors ${
                                        activeCategory === cat.key
                                            ? 'bg-primary text-primary-foreground'
                                            : 'bg-muted text-muted-foreground hover:bg-muted/80'
                                    }`}
                                >
                                    {cat.label}
                                    {count > 0 && (
                                        <span className="ml-1 opacity-70">
                                            ({count})
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {filteredIssues.length === 0 ? (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                            No issues in this category.
                        </p>
                    ) : (
                        <section className="space-y-6">
                            {Object.entries(issuesByPage).map(
                                ([pageUrl, pageIssues]) => (
                                    <div
                                        className="mb-8 bg-background/50 p-6"
                                        key={pageUrl}
                                    >
                                        <p className="truncatefont-semibold mb-4">
                                            {pageUrl}
                                        </p>
                                        {/* Reading metrics for this page */}
                                        {(() => {
                                            const metric =
                                                report.reading_metrics?.find(
                                                    (m) =>
                                                        m.page_url === pageUrl,
                                                );
                                            if (!metric) return null;
                                            return (
                                                <div className="mb-4 flex flex-wrap items-center gap-2">
                                                    <BookText className="w-5 text-muted-foreground" />
                                                    <span>
                                                        {metric.reading_level}
                                                    </span>
                                                    <Clock className="w-5 text-muted-foreground" />
                                                    <span>
                                                        {' '}
                                                        {metric.reading_time}
                                                    </span>
                                                    <BookText className="w-5 text-muted-foreground" />
                                                    <span>
                                                        {metric.word_count.toLocaleString()}{' '}
                                                        words
                                                    </span>
                                                    <BookOpenCheck className="w-5 text-muted-foreground" />
                                                    {metric.flesch_score !=
                                                        null && (
                                                        <span>
                                                            Flesch{' '}
                                                            {metric.flesch_score.toFixed(
                                                                0,
                                                            )}
                                                        </span>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                        <div className="mb-4 space-y-4">
                                            {pageIssues.map((issue, idx) => {
                                                const globalIdx =
                                                    filteredIssues.indexOf(
                                                        issue,
                                                    );
                                                const isExpanded =
                                                    expandedIssue === globalIdx;

                                                return (
                                                    <div
                                                        key={idx}
                                                        className="border bg-card transition-colors"
                                                    >
                                                        {/* Issue header — click to expand */}
                                                        <button
                                                            className="flex w-full items-center gap-4 p-6 text-left"
                                                            onClick={() =>
                                                                setExpandedIssue(
                                                                    isExpanded
                                                                        ? null
                                                                        : globalIdx,
                                                                )
                                                            }
                                                            aria-expanded={
                                                                isExpanded
                                                            }
                                                        >
                                                            <Badge
                                                                variant={severityVariant(
                                                                    issue.severity,
                                                                )}
                                                                className="mt-0.5 shrink-0 capitalize"
                                                            >
                                                                {issue.severity}
                                                            </Badge>
                                                            <div className="min-w-0 flex-1">
                                                                <p className="font-bold">
                                                                    {
                                                                        issue.issue_type
                                                                    }
                                                                </p>
                                                                <p className="mt-2">
                                                                    {
                                                                        issue.issue
                                                                    }
                                                                </p>
                                                            </div>
                                                            <div className="flex shrink-0 items-center gap-2">
                                                                {issue.wcag_criteria && (
                                                                    <span className="text-xs text-muted-foreground">
                                                                        WCAG{' '}
                                                                        {
                                                                            issue.wcag_criteria
                                                                        }
                                                                    </span>
                                                                )}
                                                                {issue.issue_id !==
                                                                    null && (
                                                                    <a
                                                                        href={`/issues/${issue.issue_id}`}
                                                                        className="text-xs text-primary hover:underline"
                                                                        onClick={(
                                                                            e,
                                                                        ) =>
                                                                            e.stopPropagation()
                                                                        }
                                                                    >
                                                                        #
                                                                        {
                                                                            issue.issue_id
                                                                        }
                                                                    </a>
                                                                )}
                                                            </div>
                                                            {isExpanded ? (
                                                                <ChevronUp className="h-6 w-6 shrink-0 text-muted-foreground" />
                                                            ) : (
                                                                <ChevronDown className="h-6 w-6 shrink-0 text-muted-foreground" />
                                                            )}
                                                        </button>

                                                        {/* Expanded content */}
                                                        {isExpanded && (
                                                            <div className="space-y-3 border-t p-6">
                                                                {/* Element HTML */}
                                                                {issue.element_html && (
                                                                    <div>
                                                                        <div className="mb-4 flex items-center justify-between">
                                                                            <span className="font-bold">
                                                                                Element
                                                                            </span>
                                                                            <button
                                                                                className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
                                                                                onClick={() =>
                                                                                    handleCopy(
                                                                                        issue.element_html!,
                                                                                        globalIdx,
                                                                                    )
                                                                                }
                                                                                aria-label={
                                                                                    copiedIndex ===
                                                                                    globalIdx
                                                                                        ? 'Copied!'
                                                                                        : 'Copy element HTML'
                                                                                }
                                                                            >
                                                                                <Copy
                                                                                    className="h-3 w-3"
                                                                                    aria-hidden="true"
                                                                                />
                                                                                {copiedIndex ===
                                                                                globalIdx
                                                                                    ? 'Copied!'
                                                                                    : 'Copy'}
                                                                            </button>
                                                                        </div>
                                                                        <pre className="mb-4 overflow-x-auto bg-muted px-3 py-2">
                                                                            <code>
                                                                                {
                                                                                    issue.element_html
                                                                                }
                                                                            </code>
                                                                        </pre>
                                                                    </div>
                                                                )}

                                                                {/* Suggestion */}
                                                                <div className="mb-4">
                                                                    <p className="mb-4 font-bold">
                                                                        Suggestion
                                                                    </p>
                                                                    <p>
                                                                        {
                                                                            issue.suggestion
                                                                        }
                                                                    </p>
                                                                </div>

                                                                {/* Suggested alt text — alt_text issues only */}
                                                                {issue.category ===
                                                                    'alt_text' &&
                                                                    issue.suggested_alt_text !=
                                                                        null && (
                                                                        <div>
                                                                            <div className="mb-4 flex items-center justify-between">
                                                                                <span className="font-bold">
                                                                                    Suggested
                                                                                    alt
                                                                                    text
                                                                                </span>
                                                                                <button
                                                                                    className="flex items-center gap-1 hover:text-foreground"
                                                                                    onClick={() =>
                                                                                        handleCopy(
                                                                                            issue.suggested_alt_text!,
                                                                                            globalIdx +
                                                                                                10000,
                                                                                        )
                                                                                    }
                                                                                    aria-label={
                                                                                        copiedIndex ===
                                                                                        globalIdx +
                                                                                            10000
                                                                                            ? 'Copied!'
                                                                                            : 'Copy suggested alt text'
                                                                                    }
                                                                                >
                                                                                    <Copy
                                                                                        className="h-3 w-3"
                                                                                        aria-hidden="true"
                                                                                    />
                                                                                    {copiedIndex ===
                                                                                    globalIdx +
                                                                                        10000
                                                                                        ? 'Copied!'
                                                                                        : 'Copy'}
                                                                                </button>
                                                                            </div>
                                                                            <pre className="mb-4 overflow-x-auto bg-muted px-3 py-2">
                                                                                <code>
                                                                                    {issue.suggested_alt_text ===
                                                                                    ''
                                                                                        ? '(empty — decorative image)'
                                                                                        : issue.suggested_alt_text}
                                                                                </code>
                                                                            </pre>
                                                                        </div>
                                                                    )}

                                                                {/* Writer / Developer notes */}
                                                                <div className="mt-4 grid gap-3 border-t-2 pt-4 sm:grid-cols-2">
                                                                    {issue.writer_note && (
                                                                        <div className="mb-4">
                                                                            <p className="my-2 font-bold">
                                                                                <UserPen />{' '}
                                                                                For
                                                                                writers
                                                                            </p>
                                                                            <p className="">
                                                                                {
                                                                                    issue.writer_note
                                                                                }
                                                                            </p>
                                                                        </div>
                                                                    )}
                                                                    {issue.developer_note && (
                                                                        <div className="">
                                                                            <p className="my-2 font-bold">
                                                                                <Terminal />{' '}
                                                                                For
                                                                                developers
                                                                            </p>
                                                                            <p className="">
                                                                                {
                                                                                    issue.developer_note
                                                                                }
                                                                            </p>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ),
                            )}
                        </section>
                    )}
                </>
            )}
        </div>
    );
}
