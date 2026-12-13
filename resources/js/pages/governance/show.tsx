import { Head, Link, router } from '@inertiajs/react';
import type { ChartOptions } from 'chart.js';
import {
    ArrowLeft,
    ChevronDown,
    ChevronUp,
    Scale,
    TrendingDown,
    TrendingUp,
    Minus,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Line } from 'react-chartjs-2';
import GovernanceReportController from '@/actions/App/Http/Controllers/GovernanceReportController';
import { useChartThemeColors } from '@/components/charts/use-chart-theme-colors';
import { ReportExportLinks } from '@/components/report-export-links';
import {
    ShareLinkManager,
    type ShareLinkSummary,
} from '@/components/share-link-manager';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import AppLayout from '@/layouts/app-layout';
import type { BreadcrumbItem } from '@/types';

// ── Types ─────────────────────────────────────────────────────────────────────

type RiskTrendPoint = { date: string; risk_score: number; open_issues: number };

type SummaryCard = {
    title: string;
    value: number;
    delta: number;
    trend: 'up' | 'down' | 'stable';
    unit?: string | null;
};

type SourceRef = {
    type: 'issue' | 'scan' | 'audit' | 'advisory' | 'content_audit';
    id: number;
    label: string;
    url: string;
};

type Recommendation = {
    priority: 'high' | 'medium' | 'low';
    title: string;
    rationale: string;
    category: string;
    action: string;
    due_by_quarter: string;
    source_refs: SourceRef[];
};

type SeverityBreakdown = Record<
    string,
    { open?: number; resolved?: number; ignored?: number }
>;
type RemediationProgress = Record<
    string,
    { total?: number; resolved?: number; rate?: number }
>;
type ComplianceStatus = Record<
    string,
    { pass?: number; fail?: number; partial?: number }
>;

type LegalPrecedent = {
    case_name: string;
    year: number | null;
    outcome: 'plaintiff_won' | 'defendant_won' | 'settled';
    relevance: string;
};

type GovernanceReport = {
    id: number;
    report_scope: 'property' | 'agency';
    period_from: string;
    period_to: string;
    status: string;
    is_scheduled: boolean;
    generated_at: string | null;
    error_message: string | null;
    executive_narrative: string | null;
    summary_cards: SummaryCard[];
    risk_trend: RiskTrendPoint[];
    severity_breakdown: SeverityBreakdown;
    remediation_progress: RemediationProgress;
    compliance_status: ComplianceStatus;
    legal_risk_rating: 'high' | 'medium' | 'low' | null;
    legal_precedents: LegalPrecedent[];
    recommendations: Recommendation[];
    property: { id: number; name: string; base_url: string } | null;
    agency: { id: number; name: string } | null;
};

type PageProps = {
    report: GovernanceReport;
    canManageShareLinks: boolean;
    canCreateShareLink: boolean;
    shareLinks: ShareLinkSummary[];
    shareUrl: string | null;
    defaultExpiryDate: string;
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Governance', href: '/governance' },
    { title: 'Report', href: '#' },
];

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

function legalRiskColor(rating: string): string {
    switch (rating) {
        case 'high':
            return 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400';
        case 'medium':
            return 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400';
        case 'low':
            return 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400';
        default:
            return 'bg-muted text-muted-foreground';
    }
}

function outcomeLabel(outcome: string): string {
    switch (outcome) {
        case 'plaintiff_won':
            return 'Plaintiff Won';
        case 'defendant_won':
            return 'Defendant Won';
        case 'settled':
            return 'Settled';
        default:
            return outcome;
    }
}

function outcomeVariant(
    outcome: string,
): 'default' | 'secondary' | 'destructive' | 'outline' {
    switch (outcome) {
        case 'plaintiff_won':
            return 'destructive';
        case 'settled':
            return 'default';
        default:
            return 'secondary';
    }
}

function severityColor(sev: string): string {
    switch (sev) {
        case 'critical':
            return 'bg-red-500';
        case 'high':
            return 'bg-orange-400';
        case 'medium':
            return 'bg-yellow-400';
        case 'low':
            return 'bg-blue-400';
        default:
            return 'bg-muted';
    }
}

function formatTrendDate(date: string): string {
    return new Date(date + 'T00:00:00').toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

function RiskTrendMiniChart({ data }: { data: RiskTrendPoint[] }) {
    const colors = useChartThemeColors();

    if (data.length === 0) {
        return (
            <p className="py-8 text-center text-sm text-muted-foreground">
                No risk trend data for this period.
            </p>
        );
    }

    const first = data[0];
    const last = data[data.length - 1];
    const chartLabel = `Risk score trend line chart: ${first.risk_score} on ${formatTrendDate(first.date)} to ${last.risk_score} on ${formatTrendDate(last.date)}. Full data in the table below.`;

    const chartData = {
        labels: data.map((p) =>
            new Date(p.date + 'T00:00:00').toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
            }),
        ),
        datasets: [
            {
                label: 'Risk score',
                data: data.map((p) => p.risk_score),
                borderColor: '#7c3aed',
                backgroundColor: 'rgba(124,58,237,0.08)',
                fill: true,
                tension: 0.3,
                pointRadius: 3,
                pointBackgroundColor: '#7c3aed',
                pointBorderColor: 'white',
                pointBorderWidth: 2,
            },
        ],
    };

    const options: ChartOptions<'line'> = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: false },
            tooltip: {
                callbacks: {
                    label: (item) => {
                        const pt = data[item.dataIndex];
                        return [
                            `Risk score: ${pt.risk_score}`,
                            `Open issues: ${pt.open_issues}`,
                        ];
                    },
                },
            },
        },
        scales: {
            x: {
                grid: { display: false },
                ticks: { color: colors.text },
            },
            y: {
                min: 0,
                ticks: { color: colors.text },
                grid: { color: colors.grid },
            },
        },
    };

    return (
        <div className="w-full">
            <div className="relative h-56">
                <Line
                    data={chartData}
                    options={options}
                    aria-label={chartLabel}
                    role="img"
                />
            </div>
            <div
                tabIndex={0}
                role="group"
                aria-labelledby="risk-trend-table-caption"
                className="mt-4 overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
                <table className="w-full text-sm">
                    <caption
                        id="risk-trend-table-caption"
                        className="text-left font-medium"
                    >
                        Risk score trend data
                    </caption>
                    <thead>
                        <tr>
                            <th scope="col" className="text-left">
                                Date
                            </th>
                            <th scope="col" className="text-right">
                                Risk score
                            </th>
                            <th scope="col" className="text-right">
                                Open issues
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {data.map((point) => (
                            <tr key={point.date}>
                                <th
                                    scope="row"
                                    className="text-left font-normal"
                                >
                                    {formatTrendDate(point.date)}
                                </th>
                                <td className="text-right tabular-nums">
                                    {point.risk_score}
                                </td>
                                <td className="text-right tabular-nums">
                                    {point.open_issues}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function Show({
    report,
    canManageShareLinks,
    canCreateShareLink,
    shareLinks,
    shareUrl,
    defaultExpiryDate,
}: PageProps) {
    const [expandedRec, setExpandedRec] = useState<number | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [tab, setTab] = useState<'summary' | 'details'>('summary');
    const [loadedWhilePending] = useState(
        report.status === 'pending' || report.status === 'processing',
    );

    const isPending =
        report.status === 'pending' || report.status === 'processing';
    const isCompleted = report.status === 'completed';

    useEffect(() => {
        if (!isPending) return;
        const timer = setInterval(() => {
            router.reload({ only: ['report'] });
        }, 5000);
        return () => clearInterval(timer);
    }, [isPending]);

    function handleDelete() {
        if (deleting) return;
        if (!confirm('Delete this report? This cannot be undone.')) return;
        setDeleting(true);
        router.delete(
            GovernanceReportController.destroy.url({ report: report.id }),
            { onFinish: () => setDeleting(false) },
        );
    }

    const scopeLabel = report.property
        ? report.property.name
        : (report.agency?.name ?? 'Agency-wide');
    const title = `Governance Report — ${scopeLabel}`;
    const severities = Object.keys(report.severity_breakdown ?? {});
    const remediationEntries = Object.entries(
        report.remediation_progress ?? {},
    );
    const hasCompliance =
        Object.keys(report.compliance_status ?? {}).length > 0;
    const wcagLevels = ['wcag_a', 'wcag_aa', 'wcag_aaa'];
    const wcagLabels: Record<string, string> = {
        wcag_a: 'WCAG A',
        wcag_aa: 'WCAG AA',
        wcag_aaa: 'WCAG AAA',
    };

    const overview = (
        <>
            <div className="grid gap-4 sm:grid-cols-1 lg:grid-cols-4 print:grid-cols-4">
                {report.executive_narrative && (
                    <div className="bg-card p-6 lg:col-span-2 print:col-span-2 print:border-0 print:p-0">
                        <h2 className="mb-4 text-sm">Executive Summary</h2>
                        <p className="leading-relaxed whitespace-pre-line">
                            {report.executive_narrative}
                        </p>
                    </div>
                )}

                {report.legal_risk_rating && (
                    <div className="bg-card p-6">
                        <div className="mb-4 flex items-center justify-between gap-2">
                            <h2 className="text-sm">Legal Risk</h2>
                            <p
                                className={`inline-flex items-center gap-2 px-3 py-1.5 text-sm font-semibold capitalize ${legalRiskColor(report.legal_risk_rating)}`}
                            >
                                <Scale aria-hidden="true" className="h-4 w-4" />
                                {report.legal_risk_rating}
                                <span className="sr-only"> risk</span>
                            </p>
                        </div>

                        {report.legal_precedents.length > 0 && (
                            <>
                                <h3 className="text-xs font-medium text-muted-foreground">
                                    Relevant Legal Precedents (
                                    {report.legal_precedents.length})
                                </h3>
                                <ul className="space-y-3">
                                    {report.legal_precedents.map((prec, i) => (
                                        <li key={i} className="py-2">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <p className="text-sm font-medium">
                                                        {prec.case_name}
                                                    </p>
                                                    {prec.year && (
                                                        <p className="mt-0.5 text-xs text-muted-foreground">
                                                            {prec.year}
                                                        </p>
                                                    )}
                                                </div>
                                                <Badge
                                                    variant={outcomeVariant(
                                                        prec.outcome,
                                                    )}
                                                    className="shrink-0"
                                                >
                                                    {outcomeLabel(prec.outcome)}
                                                </Badge>
                                            </div>
                                            <p className="mt-2 text-sm text-muted-foreground">
                                                {prec.relevance}
                                            </p>
                                        </li>
                                    ))}
                                </ul>
                            </>
                        )}
                    </div>
                )}

                {report.summary_cards.length > 0 && (
                    <div className="grid gap-4">
                        {report.summary_cards.map((card, i) => (
                            <div key={i} className="bg-card p-4">
                                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                    {card.title}
                                </p>
                                <p className="mt-1 text-2xl font-bold tabular-nums">
                                    {card.value}
                                    {card.unit && (
                                        <span className="ml-1 text-sm font-normal text-muted-foreground">
                                            {card.unit}
                                        </span>
                                    )}
                                </p>
                                <p
                                    className={`mt-1 flex items-center gap-1 text-xs ${card.trend === 'up' ? 'text-green-700 dark:text-green-400' : card.trend === 'down' ? 'text-red-700 dark:text-red-400' : 'text-muted-foreground'}`}
                                >
                                    {card.trend === 'up' && (
                                        <TrendingUp
                                            aria-hidden="true"
                                            className="h-3.5 w-3.5"
                                        />
                                    )}
                                    {card.trend === 'down' && (
                                        <TrendingDown
                                            aria-hidden="true"
                                            className="h-3.5 w-3.5"
                                        />
                                    )}
                                    {card.trend === 'stable' && (
                                        <Minus
                                            aria-hidden="true"
                                            className="h-3.5 w-3.5"
                                        />
                                    )}
                                    <span>
                                        {card.delta > 0 ? '+' : ''}
                                        {card.delta} vs previous
                                    </span>
                                </p>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {hasCompliance && (
                <section
                    aria-labelledby="wcag-compliance-heading"
                    className="bg-card p-6"
                >
                    <div className="grid items-center gap-4 sm:grid-cols-4">
                        <h2 id="wcag-compliance-heading" className="text-sm">
                            WCAG Compliance
                        </h2>
                        {wcagLevels.map((key) => {
                            const label = wcagLabels[key] ?? key;
                            const data = report.compliance_status[key] ?? {};
                            const pass = data.pass ?? 0;
                            const fail = data.fail ?? 0;
                            const partial = data.partial ?? 0;
                            const total = pass + fail + partial;
                            const pct =
                                total > 0
                                    ? Math.round((pass / total) * 100)
                                    : 0;
                            return (
                                <div key={key} className="p-4 text-center">
                                    <p className="text-sm font-semibold">
                                        {label}
                                    </p>
                                    <p className="mt-1 text-3xl font-bold tabular-nums">
                                        {pct}
                                        <span className="text-base font-normal text-muted-foreground">
                                            %
                                        </span>
                                    </p>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        pass rate
                                    </p>
                                    <p className="mt-2 flex flex-wrap justify-center gap-x-3 text-xs">
                                        <span className="text-green-700 dark:text-green-400">
                                            {pass} pass
                                        </span>
                                        <span className="text-red-700 dark:text-red-400">
                                            {fail} fail
                                        </span>
                                        {partial > 0 && (
                                            <span className="text-amber-700 dark:text-amber-400">
                                                {partial} partial
                                            </span>
                                        )}
                                    </p>
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}
        </>
    );

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={title} />

            <div className="flex flex-col gap-4 p-6 print:gap-4 print:p-0">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-center gap-3">
                        <Link
                            href="/governance"
                            aria-label="Back to governance reports"
                            className="text-muted-foreground hover:text-foreground print:hidden"
                        >
                            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
                        </Link>
                        <div>
                            <h1 className="mb-4 font-bold">{title}</h1>
                            <p>
                                Period: {report.period_from} to{' '}
                                {report.period_to}
                                {report.is_scheduled && (
                                    <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs">
                                        scheduled
                                    </span>
                                )}
                            </p>
                            {report.generated_at && (
                                <p className="hidden text-sm print:block">
                                    Generated:{' '}
                                    {new Date(
                                        report.generated_at,
                                    ).toLocaleDateString()}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 print:hidden">
                        {isCompleted && (
                            <ReportExportLinks
                                urlFor={(format) =>
                                    GovernanceReportController.exportMethod.url(
                                        { report: report.id, format },
                                    )
                                }
                            />
                        )}
                        {canManageShareLinks && (
                            <ShareLinkManager
                                reportType="governance"
                                reportId={report.id}
                                canCreate={canCreateShareLink}
                                links={shareLinks}
                                shareUrl={shareUrl}
                                defaultExpiryDate={defaultExpiryDate}
                            />
                        )}
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-destructive aria-disabled:opacity-50 dark:text-red-400"
                            onClick={handleDelete}
                            aria-disabled={deleting}
                        >
                            {deleting ? (
                                <>
                                    <Spinner
                                        role={undefined}
                                        aria-label={undefined}
                                        aria-hidden="true"
                                        className="mr-1.5 h-4 w-4"
                                    />
                                    Deleting…
                                </>
                            ) : (
                                'Delete'
                            )}
                        </Button>
                    </div>
                </div>

                <span role="status" className="sr-only">
                    {deleting ? 'Deleting report…' : ''}
                </span>

                {isCompleted && (
                    <div
                        role="group"
                        aria-label="Report view"
                        className="flex gap-1 border-b print:hidden"
                    >
                        {(['summary', 'details'] as const).map((t) => (
                            <button
                                key={t}
                                type="button"
                                aria-pressed={tab === t}
                                onClick={() => setTab(t)}
                                className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium capitalize transition-colors ${
                                    tab === t
                                        ? 'border-primary text-foreground'
                                        : 'border-transparent text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                {t}
                            </button>
                        ))}
                    </div>
                )}

                <div role="status">
                    {isPending && (
                        <div className="flex items-center gap-2 bg-muted/30 p-4">
                            <Spinner
                                role={undefined}
                                aria-label={undefined}
                                aria-hidden="true"
                                className="h-5 w-5"
                            />
                            <p className="text-sm">
                                Generating report… this may take up to a minute.
                            </p>
                        </div>
                    )}

                    {report.status === 'failed' && (
                        <div className="border border-destructive/40 bg-destructive/5 p-4">
                            <p className="text-sm font-medium text-red-700 dark:text-red-400">
                                Report generation failed.
                            </p>
                            {report.error_message && (
                                <p className="mt-1 text-xs text-muted-foreground">
                                    {report.error_message}
                                </p>
                            )}
                        </div>
                    )}

                    {loadedWhilePending && isCompleted && (
                        <p className="sr-only">
                            Report ready. Results are shown below.
                        </p>
                    )}
                </div>

                {isCompleted && tab === 'summary' && (
                    <>
                        {overview}

                        {report.risk_trend.length > 0 && (
                            <section
                                aria-labelledby="risk-trend-heading"
                                className="bg-card p-6 print:border-0 print:p-0"
                            >
                                <h2
                                    id="risk-trend-heading"
                                    className="mb-4 text-sm"
                                >
                                    Risk Score Trend
                                </h2>
                                <RiskTrendMiniChart data={report.risk_trend} />
                            </section>
                        )}
                    </>
                )}

                {isCompleted && tab === 'details' && (
                    <>
                        {overview}

                        {(severities.length > 0 ||
                            remediationEntries.length > 0) && (
                            <div className="grid gap-4 lg:grid-cols-2 print:grid-cols-2">
                                {severities.length > 0 && (
                                    <section
                                        aria-labelledby="severity-breakdown-heading"
                                        className="bg-card p-6"
                                    >
                                        <h2
                                            id="severity-breakdown-heading"
                                            className="mb-4 text-sm"
                                        >
                                            Severity Breakdown
                                        </h2>
                                        <ul className="space-y-3">
                                            {severities.map((sev) => {
                                                const data =
                                                    report.severity_breakdown[
                                                        sev
                                                    ] ?? {};
                                                const open = data.open ?? 0;
                                                const resolved =
                                                    data.resolved ?? 0;
                                                const ignored =
                                                    data.ignored ?? 0;
                                                const total =
                                                    open + resolved + ignored;
                                                return (
                                                    <li
                                                        key={sev}
                                                        className="space-y-1"
                                                    >
                                                        <div className="flex items-center justify-between text-xs">
                                                            <span className="flex items-center gap-1.5 font-medium capitalize">
                                                                <span
                                                                    aria-hidden="true"
                                                                    className={`inline-block h-2 w-2 rounded-full ${severityColor(sev)}`}
                                                                />
                                                                {sev}
                                                            </span>
                                                            <span className="text-muted-foreground">
                                                                {open} open of{' '}
                                                                {total} total
                                                            </span>
                                                        </div>
                                                        <div
                                                            aria-hidden="true"
                                                            className="flex h-2 overflow-hidden rounded-full bg-muted"
                                                        >
                                                            {total > 0 && (
                                                                <>
                                                                    <div
                                                                        className="bg-green-500"
                                                                        style={{
                                                                            width: `${(resolved / total) * 100}%`,
                                                                        }}
                                                                    />
                                                                    <div
                                                                        className="bg-red-400"
                                                                        style={{
                                                                            width: `${(open / total) * 100}%`,
                                                                        }}
                                                                    />
                                                                    <div
                                                                        className="bg-muted-foreground/30"
                                                                        style={{
                                                                            width: `${(ignored / total) * 100}%`,
                                                                        }}
                                                                    />
                                                                </>
                                                            )}
                                                        </div>
                                                        <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                                                            <span className="flex items-center gap-1">
                                                                <span
                                                                    aria-hidden="true"
                                                                    className="inline-block h-1.5 w-1.5 rounded-full bg-green-500"
                                                                />
                                                                Resolved{' '}
                                                                {resolved}
                                                            </span>
                                                            <span className="flex items-center gap-1">
                                                                <span
                                                                    aria-hidden="true"
                                                                    className="inline-block h-1.5 w-1.5 rounded-full bg-red-400"
                                                                />
                                                                Open {open}
                                                            </span>
                                                            <span className="flex items-center gap-1">
                                                                <span
                                                                    aria-hidden="true"
                                                                    className="inline-block h-1.5 w-1.5 rounded-full bg-muted-foreground/30"
                                                                />
                                                                Ignored{' '}
                                                                {ignored}
                                                            </span>
                                                        </p>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </section>
                                )}

                                {remediationEntries.length > 0 && (
                                    <section
                                        aria-labelledby="remediation-progress-heading"
                                        className="bg-card p-6"
                                    >
                                        <h2
                                            id="remediation-progress-heading"
                                            className="mb-4 text-sm"
                                        >
                                            Remediation Progress
                                        </h2>
                                        <ul className="space-y-3">
                                            {remediationEntries.map(
                                                ([sev, data]) => {
                                                    const rate = data.rate ?? 0;
                                                    const resolved =
                                                        data.resolved ?? 0;
                                                    const total =
                                                        data.total ?? 0;
                                                    return (
                                                        <li
                                                            key={sev}
                                                            className="space-y-1"
                                                        >
                                                            <div className="flex items-center justify-between text-xs">
                                                                <span className="flex items-center gap-1.5 font-medium capitalize">
                                                                    <span
                                                                        aria-hidden="true"
                                                                        className={`inline-block h-2 w-2 rounded-full ${severityColor(sev)}`}
                                                                    />
                                                                    {sev}
                                                                </span>
                                                                <span className="font-semibold tabular-nums">
                                                                    {rate}%
                                                                </span>
                                                            </div>
                                                            <div
                                                                aria-hidden="true"
                                                                className="h-2 overflow-hidden rounded-full bg-muted"
                                                            >
                                                                <div
                                                                    className="h-full rounded-full bg-violet-500"
                                                                    style={{
                                                                        width: `${rate}%`,
                                                                    }}
                                                                />
                                                            </div>
                                                            <p className="text-xs text-muted-foreground">
                                                                {resolved} of{' '}
                                                                {total} resolved
                                                            </p>
                                                        </li>
                                                    );
                                                },
                                            )}
                                        </ul>
                                    </section>
                                )}
                            </div>
                        )}

                        {report.recommendations.length > 0 && (
                            <section
                                aria-labelledby="recommendations-heading"
                                className="bg-card p-6 print:border-0 print:p-0"
                            >
                                <h2
                                    id="recommendations-heading"
                                    className="mb-4 text-sm"
                                >
                                    Recommendations
                                </h2>
                                <div className="space-y-3">
                                    {report.recommendations.map((rec, i) => {
                                        const isExpanded = expandedRec === i;
                                        const panelId = `recommendation-panel-${i}`;
                                        return (
                                            <div key={i} className="border">
                                                <h3>
                                                    <button
                                                        type="button"
                                                        className="flex w-full items-start justify-between gap-4 px-4 py-4 text-left"
                                                        onClick={() =>
                                                            setExpandedRec(
                                                                isExpanded
                                                                    ? null
                                                                    : i,
                                                            )
                                                        }
                                                        aria-expanded={
                                                            isExpanded
                                                        }
                                                        aria-controls={panelId}
                                                    >
                                                        <span className="flex min-w-0 items-start gap-4">
                                                            <Badge
                                                                variant={priorityVariant(
                                                                    rec.priority,
                                                                )}
                                                                className="mt-1 shrink-0 capitalize"
                                                            >
                                                                {rec.priority}{' '}
                                                                priority
                                                            </Badge>
                                                            <span className="min-w-0">
                                                                <span className="block text-lg font-bold">
                                                                    {rec.title}
                                                                </span>
                                                                <span className="block text-sm font-normal">
                                                                    {
                                                                        rec.category
                                                                    }{' '}
                                                                    &middot;{' '}
                                                                    {
                                                                        rec.due_by_quarter
                                                                    }
                                                                </span>
                                                            </span>
                                                        </span>
                                                        {isExpanded ? (
                                                            <ChevronUp
                                                                aria-hidden="true"
                                                                className="mt-3 h-6 w-6 shrink-0 text-muted-foreground"
                                                            />
                                                        ) : (
                                                            <ChevronDown
                                                                aria-hidden="true"
                                                                className="mt-3 h-6 w-6 shrink-0 text-muted-foreground"
                                                            />
                                                        )}
                                                    </button>
                                                </h3>

                                                <div
                                                    id={panelId}
                                                    hidden={!isExpanded}
                                                    className="grid gap-4 border-t p-8 sm:grid-cols-1 lg:grid-cols-3"
                                                >
                                                    <div>
                                                        <p className="pb-2 font-bold">
                                                            Rationale:
                                                        </p>
                                                        <p>{rec.rationale}</p>
                                                    </div>
                                                    <div>
                                                        <p className="pb-2 font-bold">
                                                            Action:
                                                        </p>
                                                        <p>{rec.action}</p>
                                                    </div>
                                                    {rec.source_refs.length >
                                                        0 && (
                                                        <div>
                                                            <p className="pb-2 font-bold">
                                                                Evidence:
                                                            </p>
                                                            <ul className="flex flex-wrap gap-2">
                                                                {rec.source_refs.map(
                                                                    (
                                                                        ref,
                                                                        ri,
                                                                    ) => (
                                                                        <li
                                                                            key={
                                                                                ri
                                                                            }
                                                                        >
                                                                            <a
                                                                                href={
                                                                                    ref.url
                                                                                }
                                                                                className="inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-2 text-xs hover:bg-muted/80"
                                                                            >
                                                                                <span className="text-muted-foreground capitalize">
                                                                                    {ref.type.replace(
                                                                                        '_',
                                                                                        ' ',
                                                                                    )}
                                                                                </span>
                                                                                <span className="font-medium">
                                                                                    #
                                                                                    {
                                                                                        ref.id
                                                                                    }
                                                                                </span>
                                                                                <span className="break-words">
                                                                                    {
                                                                                        ref.label
                                                                                    }
                                                                                </span>
                                                                            </a>
                                                                        </li>
                                                                    ),
                                                                )}
                                                            </ul>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>
                        )}
                    </>
                )}
            </div>
        </AppLayout>
    );
}
