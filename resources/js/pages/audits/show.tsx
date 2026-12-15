import { Head, Link, router } from '@inertiajs/react';
import { ArrowLeft, ChevronDown, ChevronUp, Scale } from 'lucide-react';
import { useEffect, useState } from 'react';
import AuditController from '@/actions/App/Http/Controllers/AuditController';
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

type ComplianceItem = { status: 'pass' | 'partial' | 'fail'; notes: string };
type ComplianceStatus = {
    wcag_a?: ComplianceItem;
    wcag_aa?: ComplianceItem;
    wcag_aaa?: ComplianceItem;
};
type SummaryStatistics = {
    total_issues?: number;
    critical?: number;
    serious?: number;
    moderate?: number;
    minor?: number;
    info?: number;
    count_basis?: string;
};
type TopRisk = {
    rank: number;
    title: string;
    severity: string;
    wcag_criteria: string;
    impact: string;
    occurrences: number;
};
type IssueDetail = {
    rule_key: string;
    title: string;
    severity: string;
    wcag_criteria: string;
    description: string;
    affected_pages: number;
    remediation_hint: string;
};
type Remediation = {
    priority: string;
    title: string;
    description: string;
    steps: string[];
    code_example?: string;
};

type LegalPrecedent = {
    case_name: string;
    year: number | null;
    outcome: 'plaintiff_won' | 'defendant_won' | 'settled';
    relevance: string;
};

type Audit = {
    id: number;
    title: string;
    status: 'pending' | 'processing' | 'completed' | 'failed';
    overall_score: number | null;
    executive_summary: string | null;
    compliance_status: ComplianceStatus | null;
    top_risks: TopRisk[] | null;
    issue_details: IssueDetail[] | null;
    remediations: Remediation[] | null;
    legal_precedents: LegalPrecedent[];
    summary_statistics: SummaryStatistics | null;
    error_message: string | null;
    generated_at: string | null;
    created_at: string;
    property: { id: number; name: string; base_url?: string } | null;
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Audits', href: '/audits' },
    { title: 'Audit', href: '#' },
];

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

function complianceColor(status?: string) {
    switch (status) {
        case 'pass':
            return 'text-green-700 dark:text-green-400';
        case 'partial':
            return 'text-amber-700 dark:text-amber-400';
        case 'fail':
            return 'text-red-700 dark:text-red-400';
        default:
            return 'text-muted-foreground';
    }
}

const severityLevels = [
    { key: 'critical', label: 'Critical', bar: 'bg-red-500' },
    { key: 'serious', label: 'Serious', bar: 'bg-orange-400' },
    { key: 'moderate', label: 'Moderate', bar: 'bg-yellow-400' },
    { key: 'minor', label: 'Minor', bar: 'bg-blue-400' },
    { key: 'info', label: 'Informational', bar: 'bg-slate-400' },
] as const;

const wcagLevels = [
    { key: 'wcag_a', label: 'WCAG A' },
    { key: 'wcag_aa', label: 'WCAG AA' },
    { key: 'wcag_aaa', label: 'WCAG AAA' },
] as const;

export default function Show({
    audit,
    canDelete = false,
    canManageShareLinks,
    canCreateShareLink,
    shareLinks,
    shareUrl,
    defaultExpiryDate,
}: {
    audit: Audit;
    canDelete?: boolean;
    canManageShareLinks: boolean;
    canCreateShareLink: boolean;
    shareLinks: ShareLinkSummary[];
    shareUrl: string | null;
    defaultExpiryDate: string;
}) {
    const isPending =
        audit.status === 'pending' || audit.status === 'processing';
    const isCompleted = audit.status === 'completed';
    const [tab, setTab] = useState<'details' | 'summary'>('summary');
    const [expandedRemediation, setExpandedRemediation] = useState<
        number | null
    >(null);
    const [deleting, setDeleting] = useState(false);
    const [loadedWhilePending] = useState(isPending);

    useEffect(() => {
        if (!isPending) return;
        const timer = setInterval(() => {
            router.reload({ only: ['audit'] });
        }, 5000);
        return () => clearInterval(timer);
    }, [isPending]);

    function handleDelete() {
        if (deleting) return;
        if (!confirm('Delete this audit? This cannot be undone.')) return;
        setDeleting(true);
        router.delete(AuditController.destroy.url({ audit: audit.id }), {
            onFinish: () => setDeleting(false),
        });
    }

    const title = audit.title || 'Accessibility audit';
    const generatedOn = audit.generated_at
        ? new Date(audit.generated_at).toLocaleDateString()
        : null;
    const statistics = audit.summary_statistics ?? {};
    const totalIssues = statistics.total_issues;
    const topRisks = audit.top_risks ?? [];
    const issueDetails = audit.issue_details ?? [];
    const remediations = audit.remediations ?? [];
    const legalPrecedents = audit.legal_precedents ?? [];

    const summaryCards: {
        title: string;
        value: number | string;
    }[] = [
        {
            title:
                statistics.count_basis === 'findings'
                    ? 'Total findings'
                    : 'AI-reported total',
            value: statistics.total_issues ?? 'Not available',
        },
        {
            title:
                statistics.count_basis === 'findings'
                    ? 'Critical findings'
                    : 'AI-reported critical',
            value: statistics.critical ?? 'Not available',
        },
    ];

    const overview = (
        <>
            <div className="grid gap-4 sm:grid-cols-1 lg:grid-cols-4 print:grid-cols-4">
                <div className="bg-card p-6 lg:col-span-2 print:col-span-2 print:border-0 print:p-0">
                    <h2 className="mb-4 text-sm">Executive Summary</h2>
                    <div className="space-y-3 leading-relaxed">
                        {(audit.executive_summary ?? '')
                            .split(/\n{2,}/)
                            .filter((paragraph) => paragraph.trim() !== '')
                            .map((paragraph, i) => (
                                <p key={i}>{paragraph}</p>
                            ))}
                    </div>
                </div>

                <div className="bg-card p-6">
                    <h2 className="mb-4 flex items-center gap-2 text-sm">
                        <Scale
                            aria-hidden="true"
                            className="h-4 w-4 text-muted-foreground"
                        />
                        Legal Precedents
                    </h2>
                    {legalPrecedents.length > 0 ? (
                        <ul className="space-y-3">
                            {legalPrecedents.map((precedent, i) => (
                                <li key={i} className="py-2">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="text-sm font-medium">
                                                {precedent.case_name}
                                            </p>
                                            {precedent.year && (
                                                <p className="mt-0.5 text-xs text-muted-foreground">
                                                    {precedent.year}
                                                </p>
                                            )}
                                        </div>
                                        <Badge
                                            variant={outcomeVariant(
                                                precedent.outcome,
                                            )}
                                            className="shrink-0"
                                        >
                                            {outcomeLabel(precedent.outcome)}
                                        </Badge>
                                    </div>
                                    <p className="mt-2 text-sm text-muted-foreground">
                                        {precedent.relevance}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-sm text-muted-foreground">
                            No relevant legal precedents identified.
                        </p>
                    )}
                </div>

                <div className="grid gap-4">
                    {summaryCards.map((card) => (
                        <div key={card.title} className="bg-card p-4">
                            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                                {card.title}
                            </p>
                            <p className="mt-1 text-2xl font-bold tabular-nums">
                                {card.value}
                            </p>
                        </div>
                    ))}
                    <p className="text-sm text-muted-foreground">
                        {statistics.count_basis === 'findings'
                            ? 'Findings count affected elements across the selected scans; the same issue may appear more than once.'
                            : 'Historical counts were generated by AI and may not be verified.'}
                    </p>
                </div>
            </div>

            {audit.compliance_status && (
                <section
                    aria-labelledby="wcag-compliance-heading"
                    className="bg-card p-6"
                >
                    <div className="grid items-center gap-4 sm:grid-cols-4">
                        <h2 id="wcag-compliance-heading" className="text-sm">
                            AI compliance assessment
                        </h2>
                        <p className="text-sm text-muted-foreground">
                            This AI assessment is not a conformance
                            determination.
                        </p>
                        {wcagLevels.map(({ key, label }) => {
                            const item = audit.compliance_status?.[key];
                            return (
                                <div key={key} className="p-4 text-center">
                                    <p className="text-sm font-semibold">
                                        {label}
                                    </p>
                                    <p
                                        className={`mt-1 text-2xl font-bold capitalize ${complianceColor(item?.status)}`}
                                    >
                                        {item?.status ?? 'Not assessed'}
                                    </p>
                                    {item?.notes && (
                                        <p className="mt-1 text-xs text-muted-foreground">
                                            {item.notes}
                                        </p>
                                    )}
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
            <Head
                title={`${title}${audit.property ? ` — ${audit.property.name}` : ''} — Accessibility Audit`}
            />

            <div className="flex flex-col gap-4 p-6 print:gap-4 print:p-0">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-center gap-3">
                        <Link
                            href="/audits"
                            aria-label="Back to audits"
                            className="text-muted-foreground hover:text-foreground print:hidden"
                        >
                            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
                        </Link>
                        <div>
                            <h1 className="mb-4 font-bold">{title}</h1>
                            <p>
                                {audit.property?.name ?? 'No property'}
                                {generatedOn && (
                                    <span className="ml-2 text-sm text-muted-foreground">
                                        Generated {generatedOn}
                                    </span>
                                )}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 print:hidden">
                        {isCompleted && (
                            <ReportExportLinks
                                urlFor={(format) =>
                                    AuditController.exportMethod.url({
                                        audit: audit.id,
                                        format,
                                    })
                                }
                            />
                        )}
                        {canManageShareLinks && (
                            <ShareLinkManager
                                reportType="audit"
                                reportId={audit.id}
                                canCreate={canCreateShareLink}
                                links={shareLinks}
                                shareUrl={shareUrl}
                                defaultExpiryDate={defaultExpiryDate}
                            />
                        )}
                        {canDelete && (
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
                        )}
                    </div>
                </div>

                <span role="status" className="sr-only">
                    {deleting ? 'Deleting audit…' : ''}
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
                                {audit.status === 'processing'
                                    ? 'Analysing your site… this page will refresh automatically.'
                                    : 'Waiting to start… this page will refresh automatically.'}
                            </p>
                        </div>
                    )}

                    {audit.status === 'failed' && (
                        <div className="border border-destructive/40 bg-destructive/5 p-4">
                            <p className="text-sm font-medium text-red-700 dark:text-red-400">
                                Audit failed.
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {audit.error_message ??
                                    'An unknown error occurred.'}
                            </p>
                        </div>
                    )}

                    {loadedWhilePending && isCompleted && (
                        <p className="sr-only">
                            Audit complete. Results are shown below.
                        </p>
                    )}
                </div>

                {isCompleted && tab === 'summary' && (
                    <>
                        {overview}

                        {topRisks.length > 0 && (
                            <section
                                aria-labelledby="top-issues-heading"
                                className="bg-card p-6"
                            >
                                <h2
                                    id="top-issues-heading"
                                    className="mb-4 text-sm"
                                >
                                    Top 5 Critical Issues
                                </h2>
                                <div
                                    className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                    tabIndex={0}
                                    role="group"
                                    aria-labelledby="top-issues-heading"
                                >
                                    <table className="data-table w-full text-sm">
                                        <caption className="sr-only">
                                            Top 5 critical issues, ranked by
                                            risk
                                        </caption>
                                        <thead className="border-b text-xs text-muted-foreground">
                                            <tr>
                                                <th
                                                    scope="col"
                                                    className="pr-4 pb-2 text-left font-medium"
                                                >
                                                    #
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="pr-4 pb-2 text-left font-medium"
                                                >
                                                    Risk
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="pr-4 pb-2 text-left font-medium"
                                                >
                                                    Severity
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="pr-4 pb-2 text-left font-medium"
                                                >
                                                    WCAG
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="pb-2 text-right font-medium"
                                                >
                                                    Occurrences
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y">
                                            {topRisks
                                                .slice(0, 5)
                                                .map((risk) => (
                                                    <tr
                                                        key={risk.rank}
                                                        className="hover:bg-muted/30"
                                                    >
                                                        <td className="py-2 pr-4 text-muted-foreground tabular-nums">
                                                            {risk.rank}
                                                        </td>
                                                        <th
                                                            scope="row"
                                                            className="py-2 pr-4 text-left font-medium"
                                                        >
                                                            {risk.title}
                                                        </th>
                                                        <td className="py-2 pr-4">
                                                            <Badge
                                                                variant={severityVariant(
                                                                    risk.severity,
                                                                )}
                                                            >
                                                                {risk.severity}
                                                            </Badge>
                                                        </td>
                                                        <td className="py-2 pr-4 font-mono text-xs">
                                                            {risk.wcag_criteria}
                                                        </td>
                                                        <td className="py-2 text-right tabular-nums">
                                                            {risk.occurrences}
                                                        </td>
                                                    </tr>
                                                ))}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        )}
                    </>
                )}

                {isCompleted && tab === 'details' && (
                    <>
                        {overview}

                        <div className="grid gap-4 sm:grid-cols-1 lg:grid-cols-2 print:grid-cols-2">
                            <div className="bg-card p-6">
                                <h2 className="mb-4 text-sm">
                                    Severity Breakdown
                                </h2>
                                <ul className="space-y-3">
                                    {severityLevels.map(
                                        ({ key, label, bar }) => {
                                            const count = statistics[key];
                                            const percent =
                                                count !== undefined &&
                                                totalIssues !== undefined &&
                                                totalIssues > 0
                                                    ? (count / totalIssues) *
                                                      100
                                                    : 0;
                                            return (
                                                <li
                                                    key={key}
                                                    className="space-y-1"
                                                >
                                                    <div className="flex items-center justify-between text-xs">
                                                        <span className="flex items-center gap-1.5 font-medium">
                                                            <span
                                                                aria-hidden="true"
                                                                className={`inline-block h-2 w-2 rounded-full ${bar}`}
                                                            />
                                                            {label}
                                                        </span>
                                                        <span className="font-semibold tabular-nums">
                                                            {count === undefined
                                                                ? 'Not available'
                                                                : totalIssues ===
                                                                    undefined
                                                                  ? count
                                                                  : `${count} of ${totalIssues}`}
                                                        </span>
                                                    </div>
                                                    <div
                                                        aria-hidden="true"
                                                        className="h-2 overflow-hidden rounded-full bg-muted"
                                                    >
                                                        <div
                                                            className={`h-full rounded-full ${bar}`}
                                                            style={{
                                                                width: `${percent}%`,
                                                            }}
                                                        />
                                                    </div>
                                                </li>
                                            );
                                        },
                                    )}
                                </ul>
                            </div>

                            <div className="bg-card p-6">
                                <h2
                                    id="top-risks-heading"
                                    className="mb-4 text-sm"
                                >
                                    Top Risks
                                </h2>
                                {topRisks.length > 0 ? (
                                    <div
                                        className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                        tabIndex={0}
                                        role="group"
                                        aria-labelledby="top-risks-heading"
                                    >
                                        <table className="data-table w-full text-sm">
                                            <caption className="sr-only">
                                                Top risks, ranked by severity
                                                and impact
                                            </caption>
                                            <thead className="border-b text-xs text-muted-foreground">
                                                <tr>
                                                    <th
                                                        scope="col"
                                                        className="pr-4 pb-2 text-left font-medium"
                                                    >
                                                        #
                                                    </th>
                                                    <th
                                                        scope="col"
                                                        className="pr-4 pb-2 text-left font-medium"
                                                    >
                                                        Risk
                                                    </th>
                                                    <th
                                                        scope="col"
                                                        className="pr-4 pb-2 text-left font-medium"
                                                    >
                                                        Severity
                                                    </th>
                                                    <th
                                                        scope="col"
                                                        className="pr-4 pb-2 text-left font-medium"
                                                    >
                                                        Impact
                                                    </th>
                                                    <th
                                                        scope="col"
                                                        className="pb-2 text-right font-medium"
                                                    >
                                                        Occurrences
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y">
                                                {topRisks.map((risk) => (
                                                    <tr
                                                        key={risk.rank}
                                                        className="hover:bg-muted/30"
                                                    >
                                                        <td className="py-2 pr-4 text-muted-foreground tabular-nums">
                                                            {risk.rank}
                                                        </td>
                                                        <th
                                                            scope="row"
                                                            className="py-2 pr-4 text-left font-medium"
                                                        >
                                                            {risk.title}
                                                            <span className="block font-mono text-xs font-normal text-muted-foreground">
                                                                {
                                                                    risk.wcag_criteria
                                                                }
                                                            </span>
                                                        </th>
                                                        <td className="py-2 pr-4">
                                                            <Badge
                                                                variant={severityVariant(
                                                                    risk.severity,
                                                                )}
                                                            >
                                                                {risk.severity}
                                                            </Badge>
                                                        </td>
                                                        <td className="py-2 pr-4 text-muted-foreground">
                                                            {risk.impact}
                                                        </td>
                                                        <td className="py-2 text-right tabular-nums">
                                                            {risk.occurrences}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <p className="text-sm text-muted-foreground">
                                        No risks identified.
                                    </p>
                                )}
                            </div>
                        </div>

                        {issueDetails.length > 0 && (
                            <section
                                aria-labelledby="issue-details-heading"
                                className="bg-card p-6"
                            >
                                <h2
                                    id="issue-details-heading"
                                    className="mb-4 text-sm"
                                >
                                    Issue Details
                                </h2>
                                <div
                                    className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                    tabIndex={0}
                                    role="group"
                                    aria-labelledby="issue-details-heading"
                                >
                                    <table className="data-table w-full text-sm">
                                        <caption className="sr-only">
                                            Issue details by rule, with affected
                                            pages and quick fixes
                                        </caption>
                                        <thead className="border-b text-xs text-muted-foreground">
                                            <tr>
                                                <th
                                                    scope="col"
                                                    className="pr-4 pb-2 text-left font-medium"
                                                >
                                                    Rule
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="pr-4 pb-2 text-left font-medium"
                                                >
                                                    Title
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="pr-4 pb-2 text-left font-medium"
                                                >
                                                    Severity
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="pr-4 pb-2 text-left font-medium"
                                                >
                                                    WCAG
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="pr-4 pb-2 text-right font-medium"
                                                >
                                                    Pages
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="pb-2 text-left font-medium"
                                                >
                                                    Quick Fix
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y">
                                            {issueDetails.map((issue, i) => (
                                                <tr
                                                    key={i}
                                                    className="hover:bg-muted/30"
                                                >
                                                    <td className="py-2 pr-4 font-mono text-xs text-muted-foreground">
                                                        {issue.rule_key}
                                                    </td>
                                                    <th
                                                        scope="row"
                                                        className="py-2 pr-4 text-left font-medium"
                                                    >
                                                        {issue.title}
                                                    </th>
                                                    <td className="py-2 pr-4">
                                                        <Badge
                                                            variant={severityVariant(
                                                                issue.severity,
                                                            )}
                                                        >
                                                            {issue.severity}
                                                        </Badge>
                                                    </td>
                                                    <td className="py-2 pr-4 font-mono text-xs">
                                                        {issue.wcag_criteria}
                                                    </td>
                                                    <td className="py-2 pr-4 text-right tabular-nums">
                                                        {issue.affected_pages}
                                                    </td>
                                                    <td className="py-2 text-muted-foreground">
                                                        {issue.remediation_hint}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        )}

                        {remediations.length > 0 && (
                            <section
                                aria-labelledby="remediations-heading"
                                className="bg-card p-6 print:border-0 print:p-0"
                            >
                                <h2
                                    id="remediations-heading"
                                    className="mb-4 text-sm"
                                >
                                    Remediations
                                </h2>
                                <div className="space-y-3">
                                    {remediations.map((remediation, i) => {
                                        const isExpanded =
                                            expandedRemediation === i;
                                        const panelId = `remediation-panel-${i}`;
                                        return (
                                            <div key={i} className="border">
                                                <h3>
                                                    <button
                                                        type="button"
                                                        className="flex w-full items-start justify-between gap-4 px-4 py-4 text-left"
                                                        onClick={() =>
                                                            setExpandedRemediation(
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
                                                                    remediation.priority,
                                                                )}
                                                                className="mt-1 shrink-0 capitalize"
                                                            >
                                                                {
                                                                    remediation.priority
                                                                }{' '}
                                                                priority
                                                            </Badge>
                                                            <span className="min-w-0">
                                                                <span className="block text-lg font-bold">
                                                                    {
                                                                        remediation.title
                                                                    }
                                                                </span>
                                                                <span className="block text-sm font-normal">
                                                                    {
                                                                        remediation
                                                                            .steps
                                                                            .length
                                                                    }{' '}
                                                                    {remediation
                                                                        .steps
                                                                        .length ===
                                                                    1
                                                                        ? 'step'
                                                                        : 'steps'}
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
                                                            Description:
                                                        </p>
                                                        <p>
                                                            {
                                                                remediation.description
                                                            }
                                                        </p>
                                                    </div>
                                                    {remediation.steps.length >
                                                        0 && (
                                                        <div>
                                                            <p className="pb-2 font-bold">
                                                                Steps:
                                                            </p>
                                                            <ol className="list-decimal space-y-1 pl-5">
                                                                {remediation.steps.map(
                                                                    (
                                                                        step,
                                                                        si,
                                                                    ) => (
                                                                        <li
                                                                            key={
                                                                                si
                                                                            }
                                                                        >
                                                                            {
                                                                                step
                                                                            }
                                                                        </li>
                                                                    ),
                                                                )}
                                                            </ol>
                                                        </div>
                                                    )}
                                                    {remediation.code_example && (
                                                        <div className="min-w-0">
                                                            <p
                                                                id={`code-label-${i}`}
                                                                className="pb-2 font-bold"
                                                            >
                                                                Code example:
                                                            </p>
                                                            <div
                                                                role="group"
                                                                aria-labelledby={`code-label-${i}`}
                                                                tabIndex={0}
                                                                className="overflow-x-auto rounded bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                                            >
                                                                <pre className="px-4 py-3 text-xs">
                                                                    <code>
                                                                        {
                                                                            remediation.code_example
                                                                        }
                                                                    </code>
                                                                </pre>
                                                            </div>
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
