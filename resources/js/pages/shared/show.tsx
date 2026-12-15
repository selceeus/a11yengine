import { Head, useForm } from '@inertiajs/react';
import {
    useEffect,
    useId,
    useRef,
    useState,
    type FormEvent,
    type Ref,
} from 'react';
import PublicShareController from '@/actions/App/Http/Controllers/PublicShareController';
import { AccessiblePasswordField } from '@/components/share-link-manager';
import { Button } from '@/components/ui/button';

type Property = { name: string; base_url: string };
type Risk = {
    title?: string;
    severity?: string;
    wcag_criteria?: string;
    impact?: string;
    occurrences?: number;
    count?: number;
};
type IssueDetail = {
    title?: string;
    severity?: string;
    wcag_criteria?: string;
    description?: string;
    affected_pages?: number;
    remediation_hint?: string;
};
type Remediation = {
    priority?: string;
    title?: string;
    description?: string;
    steps?: string[];
    code_example?: string | null;
};
type LegalPrecedent = {
    case_name?: string;
    year?: number | null;
    outcome?: string;
    relevance?: string;
};
type AuditReport = {
    type: 'audit';
    title: string;
    generated_at: string | null;
    executive_summary: string | null;
    compliance_status: Record<
        string,
        string | { status?: string; notes?: string }
    >;
    summary_statistics: Record<string, string | number>;
    top_risks: Risk[];
    issue_details: IssueDetail[];
    remediations: Remediation[];
    legal_precedents: LegalPrecedent[];
    property: Property | null;
};
type GovernanceReport = {
    type: 'governance';
    report_scope: string;
    period_from: string;
    period_to: string;
    generated_at: string | null;
    executive_narrative: string | null;
    summary_cards: {
        title: string;
        value: string | number;
        delta?: number;
        trend?: string;
        unit?: string | null;
    }[];
    risk_trend: { date: string; risk_score: number; open_issues: number }[];
    severity_breakdown: Record<string, Record<string, number>>;
    remediation_progress: Record<string, Record<string, number>>;
    compliance_status: Record<string, Record<string, number>>;
    legal_risk_rating: string | null;
    legal_precedents: LegalPrecedent[];
    recommendations: {
        priority?: string;
        title?: string;
        rationale?: string;
        category?: string;
        action?: string;
        due_by_quarter?: string;
    }[];
    property: Property | null;
    agency_name: string | null;
};
type ConformanceReport = {
    type: 'conformance';
    product_name: string;
    product_version: string | null;
    edition: string;
    evaluation_methods: string[];
    evaluation_date: string;
    published_at: string | null;
    property: Property | null;
    criteria: {
        criterion: string;
        level: string;
        title: string;
        conformance: string;
        remarks: string | null;
    }[];
};
type AccessibilityStatement = {
    type: 'statement';
    property: Property;
    commitment: string;
    standard: string;
    conformance_description: string;
    acr_evaluation_date: string | null;
    known_limitations: string | null;
    feedback_email: string | null;
    feedback_url: string | null;
    assessment_approach: string;
    assessment_date: string;
    updated_at: string;
};
type PublicReport =
    | AuditReport
    | GovernanceReport
    | ConformanceReport
    | AccessibilityStatement;

function dateLabel(value: string | null): string {
    return value
        ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(
              new Date(value),
          )
        : 'Not recorded';
}

function titleCase(value: string): string {
    return value
        .replaceAll('_', ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function ReportProperty({ property }: { property: Property | null }) {
    if (!property) {
        return null;
    }

    return (
        <p className="mt-2 text-sm text-muted-foreground">
            {property.name} ·{' '}
            <span className="break-all">{property.base_url}</span>
        </p>
    );
}

function AuditContent({
    report,
    headingRef,
}: {
    report: AuditReport;
    headingRef: Ref<HTMLHeadingElement>;
}) {
    return (
        <>
            <header>
                <h1
                    ref={headingRef}
                    tabIndex={-1}
                    className="text-3xl font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                >
                    {report.title}
                </h1>
                <ReportProperty property={report.property} />
                <p className="mt-2 text-sm text-muted-foreground">
                    Generated {dateLabel(report.generated_at)}
                </p>
            </header>

            <section className="mt-8 rounded-lg border p-5">
                <h2 className="text-xl font-semibold">Audit summary</h2>
                {report.executive_summary && (
                    <p className="mt-3 whitespace-pre-wrap">
                        {report.executive_summary}
                    </p>
                )}
                {Object.keys(report.summary_statistics).length > 0 && (
                    <>
                        <p className="mt-3 text-sm text-muted-foreground">
                            {report.summary_statistics.count_basis ===
                            'findings'
                                ? 'Findings count affected elements across selected scans and may repeat.'
                                : 'Historical counts were generated by AI and may not be verified.'}
                        </p>
                        <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {Object.entries(report.summary_statistics)
                                .filter(([key]) => key !== 'count_basis')
                                .map(([key, value]) => (
                                    <div
                                        key={key}
                                        className="rounded-md bg-muted/50 p-3"
                                    >
                                        <dt className="text-sm text-muted-foreground">
                                            {key === 'total_issues'
                                                ? report.summary_statistics
                                                      .count_basis ===
                                                  'findings'
                                                    ? 'Total findings'
                                                    : 'AI-reported total'
                                                : titleCase(key)}
                                        </dt>
                                        <dd className="font-medium">{value}</dd>
                                    </div>
                                ))}
                        </dl>
                    </>
                )}
            </section>

            {Object.keys(report.compliance_status).length > 0 && (
                <section className="mt-8">
                    <h2 className="text-xl font-semibold">
                        AI compliance assessment
                    </h2>
                    <p className="mt-2 text-sm text-muted-foreground">
                        This AI assessment is not a conformance determination.
                    </p>
                    <dl className="mt-3 grid gap-3 sm:grid-cols-3">
                        {Object.entries(report.compliance_status).map(
                            ([key, result]) => {
                                const status =
                                    typeof result === 'string'
                                        ? result
                                        : result.status;
                                const notes =
                                    typeof result === 'string'
                                        ? null
                                        : result.notes;

                                return (
                                    <div
                                        key={key}
                                        className="rounded-lg border p-4"
                                    >
                                        <dt className="font-medium">
                                            {titleCase(key)}
                                        </dt>
                                        <dd className="mt-1">
                                            {status
                                                ? titleCase(status)
                                                : 'Not recorded'}
                                        </dd>
                                        {notes && (
                                            <dd className="mt-2 text-sm text-muted-foreground">
                                                {notes}
                                            </dd>
                                        )}
                                    </div>
                                );
                            },
                        )}
                    </dl>
                </section>
            )}

            {report.top_risks.length > 0 && (
                <section className="mt-8">
                    <h2 className="text-xl font-semibold">Top risks</h2>
                    <ul className="mt-3 grid gap-3 md:grid-cols-2">
                        {report.top_risks.map((risk, index) => (
                            <li
                                key={`${risk.title}-${index}`}
                                className="rounded-lg border p-4"
                            >
                                <h3 className="font-semibold">
                                    {risk.title ?? 'Risk'}
                                </h3>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    {risk.severity
                                        ? `Severity: ${risk.severity}`
                                        : ''}
                                    {risk.wcag_criteria
                                        ? ` · WCAG ${risk.wcag_criteria}`
                                        : ''}
                                    {risk.occurrences !== undefined
                                        ? ` · ${risk.occurrences} occurrences`
                                        : ''}
                                    {risk.count !== undefined
                                        ? ` · ${risk.count} occurrences`
                                        : ''}
                                </p>
                                {risk.impact && (
                                    <p className="mt-2">{risk.impact}</p>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {report.issue_details.length > 0 && (
                <section className="mt-8">
                    <h2 className="text-xl font-semibold">Issue details</h2>
                    <ul className="mt-3 space-y-3">
                        {report.issue_details.map((issue, index) => (
                            <li
                                key={`${issue.title}-${index}`}
                                className="rounded-lg border p-4"
                            >
                                <h3 className="font-semibold">
                                    {issue.title ?? 'Accessibility issue'}
                                </h3>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    {issue.severity
                                        ? `Severity: ${issue.severity}`
                                        : ''}
                                    {issue.wcag_criteria
                                        ? ` · WCAG ${issue.wcag_criteria}`
                                        : ''}
                                    {issue.affected_pages !== undefined
                                        ? ` · ${issue.affected_pages} affected pages`
                                        : ''}
                                </p>
                                {issue.description && (
                                    <p className="mt-2">{issue.description}</p>
                                )}
                                {issue.remediation_hint && (
                                    <p className="mt-2">
                                        <strong>Suggested action:</strong>{' '}
                                        {issue.remediation_hint}
                                    </p>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {report.remediations.length > 0 && (
                <section className="mt-8">
                    <h2 className="text-xl font-semibold">
                        Remediation guidance
                    </h2>
                    <ul className="mt-3 space-y-3">
                        {report.remediations.map((item, index) => (
                            <li
                                key={`${item.title}-${index}`}
                                className="rounded-lg border p-4"
                            >
                                <h3 className="font-semibold">
                                    {item.title ?? 'Recommended action'}
                                </h3>
                                {item.priority && (
                                    <p className="mt-1 text-sm">
                                        Priority: {item.priority}
                                    </p>
                                )}
                                {item.description && (
                                    <p className="mt-2">{item.description}</p>
                                )}
                                {item.steps && (
                                    <ol className="mt-2 list-inside list-decimal">
                                        {item.steps.map((step, stepIndex) => (
                                            <li key={`${stepIndex}-${step}`}>
                                                {step}
                                            </li>
                                        ))}
                                    </ol>
                                )}
                                {item.code_example && (
                                    <pre className="mt-3 overflow-x-auto rounded bg-muted p-3 text-sm">
                                        <code>{item.code_example}</code>
                                    </pre>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {report.legal_precedents.length > 0 && (
                <section className="mt-8">
                    <h2 className="text-xl font-semibold">Legal precedents</h2>
                    <ul className="mt-3 space-y-3">
                        {report.legal_precedents.map((item, index) => (
                            <li
                                key={`${item.case_name}-${index}`}
                                className="rounded-lg border p-4"
                            >
                                <h3 className="font-semibold">
                                    {item.case_name}
                                    {item.year ? ` (${item.year})` : ''}
                                </h3>
                                {item.outcome && (
                                    <p className="mt-1 text-sm">
                                        Outcome: {titleCase(item.outcome)}
                                    </p>
                                )}
                                {item.relevance && (
                                    <p className="mt-2">{item.relevance}</p>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </>
    );
}

function GovernanceContent({
    report,
    headingRef,
}: {
    report: GovernanceReport;
    headingRef: Ref<HTMLHeadingElement>;
}) {
    const scope = report.property?.name ?? report.agency_name ?? 'Agency-wide';

    return (
        <>
            <header>
                <h1
                    ref={headingRef}
                    tabIndex={-1}
                    className="text-3xl font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                >
                    Governance report — {scope}
                </h1>
                <ReportProperty property={report.property} />
                <p className="mt-2 text-sm text-muted-foreground">
                    Period: {report.period_from} to {report.period_to} ·
                    Generated {dateLabel(report.generated_at)}
                </p>
            </header>
            {report.executive_narrative && (
                <section className="mt-8 rounded-lg border p-5">
                    <h2 className="text-xl font-semibold">Executive summary</h2>
                    <p className="mt-3 whitespace-pre-wrap">
                        {report.executive_narrative}
                    </p>
                </section>
            )}
            {report.summary_cards.length > 0 && (
                <section className="mt-8">
                    <h2 className="text-xl font-semibold">Report metrics</h2>
                    <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {report.summary_cards.map((card, index) => (
                            <div
                                key={`${card.title}-${index}`}
                                className="rounded-lg border p-4"
                            >
                                <dt className="text-sm text-muted-foreground">
                                    {card.title}
                                </dt>
                                <dd className="mt-1 text-2xl font-semibold">
                                    {card.value}
                                    {card.unit ?? ''}
                                </dd>
                            </div>
                        ))}
                    </dl>
                    {report.summary_cards.some(
                        (card) => card.delta !== undefined,
                    ) && (
                        <p className="mt-3 text-sm text-muted-foreground">
                            Historical summary cards were generated by AI and
                            may not be verified.
                        </p>
                    )}
                </section>
            )}
            {report.risk_trend.length > 0 && (
                <section className="mt-8">
                    <h2 className="text-xl font-semibold">Risk trend</h2>
                    <ol className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {report.risk_trend.map((point) => (
                            <li
                                key={point.date}
                                className="rounded-lg border p-4"
                            >
                                <h3 className="font-medium">
                                    {dateLabel(point.date)}
                                </h3>
                                <p className="mt-1">
                                    Risk score: {point.risk_score}
                                </p>
                                <p>Open issues: {point.open_issues}</p>
                            </li>
                        ))}
                    </ol>
                </section>
            )}
            {Object.keys(report.severity_breakdown).length > 0 && (
                <section className="mt-8">
                    <h2 className="text-xl font-semibold">Issue severity</h2>
                    <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {Object.entries(report.severity_breakdown).map(
                            ([severity, counts]) => (
                                <div
                                    key={severity}
                                    className="rounded-lg border p-4"
                                >
                                    <dt className="font-medium">
                                        {titleCase(severity)}
                                    </dt>
                                    {Object.entries(counts).map(
                                        ([state, count]) => (
                                            <dd
                                                key={state}
                                                className="mt-1 text-sm"
                                            >
                                                {titleCase(state)}: {count}
                                            </dd>
                                        ),
                                    )}
                                </div>
                            ),
                        )}
                    </dl>
                </section>
            )}
            {Object.keys(report.remediation_progress).length > 0 && (
                <section className="mt-8">
                    <h2 className="text-xl font-semibold">
                        Remediation progress
                    </h2>
                    <p className="mt-2 text-sm text-muted-foreground">
                        Counts are currently resolved issues. Historical reports
                        contain all-time counts; newer reports count resolutions
                        recorded during the reporting period.
                    </p>
                    <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {Object.entries(report.remediation_progress).map(
                            ([severity, progress]) => (
                                <div
                                    key={severity}
                                    className="rounded-lg border p-4"
                                >
                                    <dt className="font-medium">
                                        {titleCase(severity)}
                                    </dt>
                                    <dd className="mt-1 text-sm">
                                        {progress.resolved_in_period !==
                                        undefined
                                            ? `Resolved in period: ${progress.resolved_in_period}`
                                            : `Resolved all-time: ${progress.resolved ?? 0}`}
                                    </dd>
                                </div>
                            ),
                        )}
                    </dl>
                </section>
            )}
            {Object.keys(report.compliance_status).length > 0 && (
                <section className="mt-8">
                    <h2 className="text-xl font-semibold">
                        Observed WCAG criteria with issues
                    </h2>
                    <p className="mt-2 text-sm text-muted-foreground">
                        These are not pass rates or a conformance assessment.
                        Unmapped and untested criteria are not counted.
                    </p>
                    <dl className="mt-3 grid gap-3 sm:grid-cols-3">
                        {Object.entries(report.compliance_status).map(
                            ([level, counts]) => (
                                <div
                                    key={level}
                                    className="rounded-lg border p-4"
                                >
                                    <dt className="font-medium">
                                        {titleCase(level)}
                                    </dt>
                                    <dd className="mt-1 text-sm">
                                        {counts.fail === undefined
                                            ? 'Not available'
                                            : `${counts.fail} criteria with recorded issues`}
                                    </dd>
                                </div>
                            ),
                        )}
                    </dl>
                </section>
            )}
            {report.recommendations.length > 0 && (
                <section className="mt-8">
                    <h2 className="text-xl font-semibold">Recommendations</h2>
                    <ol className="mt-3 space-y-3">
                        {report.recommendations.map((item, index) => (
                            <li
                                key={`${item.title}-${index}`}
                                className="rounded-lg border p-4"
                            >
                                <h3 className="font-semibold">
                                    {item.title ?? 'Recommendation'}
                                </h3>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    {item.priority
                                        ? `Priority: ${item.priority}`
                                        : ''}
                                    {item.due_by_quarter
                                        ? ` · Target: ${item.due_by_quarter}`
                                        : ''}
                                </p>
                                {item.rationale && (
                                    <p className="mt-2">{item.rationale}</p>
                                )}
                                {item.action && (
                                    <p className="mt-2">
                                        <strong>Action:</strong> {item.action}
                                    </p>
                                )}
                            </li>
                        ))}
                    </ol>
                </section>
            )}
            {report.legal_precedents.length > 0 && (
                <section className="mt-8">
                    <h2 className="text-xl font-semibold">Legal precedents</h2>
                    <ul className="mt-3 space-y-3">
                        {report.legal_precedents.map((item, index) => (
                            <li
                                key={`${item.case_name}-${index}`}
                                className="rounded-lg border p-4"
                            >
                                <h3 className="font-semibold">
                                    {item.case_name}
                                    {item.year ? ` (${item.year})` : ''}
                                </h3>
                                {item.outcome && (
                                    <p className="mt-1 text-sm">
                                        Outcome: {titleCase(item.outcome)}
                                    </p>
                                )}
                                {item.relevance && (
                                    <p className="mt-2">{item.relevance}</p>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            <p className="mt-8 text-sm text-muted-foreground">
                Legal risk rating:{' '}
                {report.legal_risk_rating
                    ? titleCase(report.legal_risk_rating)
                    : 'Not recorded'}
            </p>
        </>
    );
}

function ConformanceContent({
    report,
    headingRef,
}: {
    report: ConformanceReport;
    headingRef: Ref<HTMLHeadingElement>;
}) {
    return (
        <>
            <header>
                <h1
                    ref={headingRef}
                    tabIndex={-1}
                    className="text-3xl font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                >
                    Accessibility Conformance Report
                </h1>
                <p className="mt-2 text-lg font-medium">
                    {report.product_name}
                    {report.product_version
                        ? `, version ${report.product_version}`
                        : ''}
                </p>
                <ReportProperty property={report.property} />
                <p className="mt-2 text-sm text-muted-foreground">
                    WCAG 2.2 · Evaluated {dateLabel(report.evaluation_date)} ·
                    Published {dateLabel(report.published_at)}
                </p>
            </header>
            <p className="mt-6 rounded-lg border border-amber-700/40 bg-amber-50 p-4 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
                This report reflects the stated evaluation and does not
                guarantee conformance beyond the criteria and remarks below.
            </p>
            <section className="mt-8 rounded-lg border p-5">
                <h2 className="text-xl font-semibold">Evaluation methods</h2>
                <ul className="mt-3 list-inside list-disc">
                    {report.evaluation_methods.map((method, index) => (
                        <li key={`${method}-${index}`}>{method}</li>
                    ))}
                </ul>
            </section>
            <section className="mt-8">
                <h2 className="text-xl font-semibold">
                    WCAG 2.2 Level A and AA criteria
                </h2>
                <ol className="mt-3 space-y-3">
                    {report.criteria.map((criterion) => (
                        <li
                            key={criterion.criterion}
                            className="rounded-lg border p-4"
                        >
                            <h3 className="font-semibold">
                                {criterion.criterion} {criterion.title}{' '}
                                <span className="font-normal">
                                    ({criterion.level})
                                </span>
                            </h3>
                            <p className="mt-1">
                                Conformance: {titleCase(criterion.conformance)}
                            </p>
                            {criterion.remarks && (
                                <p className="mt-2 whitespace-pre-wrap">
                                    {criterion.remarks}
                                </p>
                            )}
                        </li>
                    ))}
                </ol>
            </section>
        </>
    );
}

function StatementContent({
    report,
    headingRef,
}: {
    report: AccessibilityStatement;
    headingRef: Ref<HTMLHeadingElement>;
}) {
    const limitations = (report.known_limitations ?? '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

    return (
        <>
            <header className="break-words">
                <h1
                    ref={headingRef}
                    tabIndex={-1}
                    className="text-3xl font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                >
                    Accessibility statement for {report.property.name}
                </h1>
                <ReportProperty property={report.property} />
                <p className="mt-4 whitespace-pre-wrap">{report.commitment}</p>
            </header>
            <section className="mt-8">
                <h2 className="text-xl font-semibold">Conformance status</h2>
                <p className="mt-2">Our target is {report.standard}.</p>
                <p className="mt-2">{report.conformance_description}</p>
                {report.acr_evaluation_date && (
                    <p className="mt-2">
                        Latest ACR evaluation date:{' '}
                        <time dateTime={report.acr_evaluation_date}>
                            {report.acr_evaluation_date}
                        </time>
                    </p>
                )}
            </section>
            <section className="mt-8 break-words">
                <h2 className="text-xl font-semibold">Known limitations</h2>
                {limitations.length ? (
                    <ul className="mt-2 list-inside list-disc space-y-1">
                        {limitations.map((limitation, index) => (
                            <li key={`${index}-${limitation}`}>{limitation}</li>
                        ))}
                    </ul>
                ) : (
                    <p className="mt-2">
                        No limitations have been recorded in this statement.
                    </p>
                )}
            </section>
            <section className="mt-8 break-words">
                <h2 className="text-xl font-semibold">Feedback</h2>
                <p className="mt-2">
                    Please contact us if you experience an accessibility
                    barrier.
                </p>
                {report.feedback_email && (
                    <p className="mt-2">
                        <a
                            className="underline"
                            href={`mailto:${report.feedback_email}`}
                        >
                            {report.feedback_email}
                        </a>
                    </p>
                )}
                {report.feedback_url && (
                    <p className="mt-2">
                        <a className="underline" href={report.feedback_url}>
                            Accessibility feedback form
                        </a>
                    </p>
                )}
            </section>
            <section className="mt-8 break-words">
                <h2 className="text-xl font-semibold">Assessment</h2>
                <p className="mt-2 whitespace-pre-wrap">
                    {report.assessment_approach}
                </p>
                <p className="mt-2">
                    Assessment date:{' '}
                    <time dateTime={report.assessment_date}>
                        {report.assessment_date}
                    </time>
                </p>
                <p className="mt-2">
                    Statement last updated:{' '}
                    <time dateTime={report.updated_at}>
                        {report.updated_at}
                    </time>
                </p>
            </section>
        </>
    );
}

export default function Show({
    report,
    requiresPassword,
    token,
}: {
    report: PublicReport | null;
    requiresPassword: boolean;
    token: string;
}) {
    const id = useId();
    const passwordRef = useRef<HTMLInputElement>(null);
    const reportHeadingRef = useRef<HTMLHeadingElement>(null);
    const wasPasswordRequired = useRef(requiresPassword);
    const [status, setStatus] = useState('');
    const passwordForm = useForm({ password: '' });

    useEffect(() => {
        if (passwordForm.errors.password) {
            passwordRef.current?.focus();
        }
    }, [passwordForm.errors.password]);

    useEffect(() => {
        if (wasPasswordRequired.current && !requiresPassword) {
            reportHeadingRef.current?.focus();
        }

        wasPasswordRequired.current = requiresPassword;
    }, [requiresPassword]);

    function submitPassword(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        passwordForm.post(PublicShareController.verifyPassword.url({ token }), {
            preserveScroll: true,
            onSuccess: () => setStatus('Report unlocked.'),
        });
    }

    const pageTitle =
        report?.type === 'audit'
            ? report.title
            : report?.type === 'governance'
              ? `${report.property?.name ?? report.agency_name ?? 'Agency-wide'} governance report (${report.period_from} to ${report.period_to})`
              : report?.type === 'conformance'
                ? `${report.product_name}${report.product_version ? `, version ${report.product_version}` : ''} accessibility conformance report`
                : report?.type === 'statement'
                  ? `${report.property.name} accessibility statement`
                  : 'Shared accessibility report';

    return (
        <>
            <Head title={pageTitle}>
                <meta name="robots" content="noindex, nofollow, noarchive" />
            </Head>
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:rounded focus:bg-background focus:px-4 focus:py-2 focus:shadow-md focus:ring-2 focus:ring-ring"
            >
                Skip to report
            </a>
            <main
                id="main-content"
                className="mx-auto min-h-screen w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8"
            >
                <div className="rounded-lg border bg-card p-5 sm:p-8">
                    <p className="mb-6 text-sm text-muted-foreground">
                        Shared read-only accessibility{' '}
                        {report?.type === 'statement' ? 'statement' : 'report'}
                    </p>
                    <p
                        role="status"
                        aria-live="polite"
                        aria-atomic="true"
                        className="sr-only"
                    >
                        {passwordForm.processing
                            ? 'Checking password…'
                            : status}
                    </p>
                    {requiresPassword ? (
                        <section
                            aria-labelledby={`${id}-heading`}
                            className="max-w-xl"
                        >
                            <h1
                                id={`${id}-heading`}
                                className="text-2xl font-bold"
                            >
                                Password required
                            </h1>
                            <p className="mt-2 text-muted-foreground">
                                Enter the password provided by the person who
                                shared this report.
                            </p>
                            <form
                                onSubmit={submitPassword}
                                className="mt-6 space-y-4"
                            >
                                <AccessiblePasswordField
                                    id={`${id}-password`}
                                    label="Report password"
                                    value={passwordForm.data.password}
                                    autocomplete="current-password"
                                    description="You can paste the password or use your password manager."
                                    error={passwordForm.errors.password}
                                    required
                                    inputRef={passwordRef}
                                    onChange={(value) =>
                                        passwordForm.setData('password', value)
                                    }
                                />
                                <Button
                                    type="submit"
                                    disabled={passwordForm.processing}
                                >
                                    {passwordForm.processing
                                        ? 'Checking password…'
                                        : 'View report'}
                                </Button>
                            </form>
                        </section>
                    ) : report ? (
                        report.type === 'audit' ? (
                            <AuditContent
                                report={report}
                                headingRef={reportHeadingRef}
                            />
                        ) : report.type === 'governance' ? (
                            <GovernanceContent
                                report={report}
                                headingRef={reportHeadingRef}
                            />
                        ) : report.type === 'conformance' ? (
                            <ConformanceContent
                                report={report}
                                headingRef={reportHeadingRef}
                            />
                        ) : (
                            <StatementContent
                                report={report}
                                headingRef={reportHeadingRef}
                            />
                        )
                    ) : (
                        <h1 className="text-2xl font-bold">
                            This shared report is unavailable.
                        </h1>
                    )}
                </div>
            </main>
            <footer className="mx-auto mt-6 w-full max-w-5xl px-4 pb-8 text-center text-sm text-muted-foreground sm:px-6 lg:px-8">
                Shared links are read-only and can be revoked by the report
                owner.
            </footer>
        </>
    );
}
