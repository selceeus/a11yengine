import { Head, Link } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import RiskAdvisoryController from '@/actions/App/Http/Controllers/RiskAdvisoryController';
import { ReportExportLinks } from '@/components/report-export-links';
import { Badge } from '@/components/ui/badge';
import AppLayout from '@/layouts/app-layout';
import type { BreadcrumbItem } from '@/types';

type Priority = {
    rank: number;
    rule_key: string;
    severity: string;
    risk_reduction_score: number;
    rationale: string;
    recommended_action: string;
};

type Advisory = {
    id: number;
    status: string;
    priorities: Priority[];
    total_recommendations: number | null;
    issues_analyzed: number | null;
    generated_at: string | null;
    error_message: string | null;
    property: { id: number; name: string; base_url: string } | null;
    organization: { id: number; name: string } | null;
};

type PageProps = { advisory: Advisory };

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Risk Advisory', href: '/risk-advisory' },
    { title: 'Details', href: '#' },
];

function severityVariant(
    sev: string,
): 'default' | 'secondary' | 'destructive' | 'outline' {
    switch (sev.toLowerCase()) {
        case 'critical':
            return 'destructive';
        case 'serious':
        case 'high':
            return 'default';
        case 'moderate':
        case 'medium':
            return 'secondary';
        default:
            return 'outline';
    }
}

export default function Show({ advisory }: PageProps) {
    const propertyName = advisory.property?.name ?? 'Unknown property';

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`Risk Advisory — ${propertyName}`} />

            <div className="flex flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between print:hidden">
                    <div className="flex items-center gap-3">
                        <Link
                            href="/risk-advisory"
                            aria-label="Back to risk advisories"
                            className="text-muted-foreground hover:text-foreground"
                        >
                            <ArrowLeft aria-hidden="true" className="h-5 w-5" />
                        </Link>
                        <div>
                            <h1 className="mb-4 text-2xl font-bold">
                                Risk Advisory — {propertyName}
                            </h1>
                            <p className="text-sm">
                                {advisory.property?.base_url}
                                {advisory.generated_at && (
                                    <>
                                        {' '}
                                        &middot; Generated{' '}
                                        {new Date(
                                            advisory.generated_at,
                                        ).toLocaleDateString()}
                                    </>
                                )}
                            </p>
                        </div>
                    </div>

                    <ReportExportLinks
                        urlFor={(format) =>
                            RiskAdvisoryController.exportMethod.url({
                                riskAdvisory: advisory.id,
                                format,
                            })
                        }
                    />
                </div>

                {/* Print header */}
                <div className="hidden print:block">
                    <h1 className="mb-4 text-2xl font-bold">
                        Risk Advisory — {propertyName}
                    </h1>
                    {advisory.generated_at && (
                        <p className="text-sm">
                            Generated:{' '}
                            {new Date(
                                advisory.generated_at,
                            ).toLocaleDateString()}
                        </p>
                    )}
                </div>

                {/* Status */}
                {advisory.status === 'failed' && (
                    <div className="rounded border border-destructive/40 bg-destructive/5 p-4">
                        <p className="text-sm font-medium text-destructive">
                            Advisory generation failed.
                        </p>
                        {advisory.error_message && (
                            <p className="mt-1 text-xs text-muted-foreground">
                                {advisory.error_message}
                            </p>
                        )}
                    </div>
                )}

                {/* Summary stats */}
                <div className="grid gap-4 sm:grid-cols-3 print:grid-cols-3">
                    <div className="rounded border bg-card p-4">
                        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                            Recommendations
                        </p>
                        <p className="mt-1 text-2xl font-bold tabular-nums">
                            {advisory.total_recommendations ?? 0}
                        </p>
                    </div>
                    <div className="rounded border bg-card p-4">
                        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                            Issues Analyzed
                        </p>
                        <p className="mt-1 text-2xl font-bold tabular-nums">
                            {advisory.issues_analyzed ?? 0}
                        </p>
                    </div>
                    <div className="rounded border bg-card p-4">
                        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                            Priorities
                        </p>
                        <p className="mt-1 text-2xl font-bold tabular-nums">
                            {advisory.priorities.length}
                        </p>
                    </div>
                </div>

                {/* Priorities table */}
                {advisory.priorities.length > 0 && (
                    <div className="rounded border">
                        <div className="border-b bg-muted/30 px-4 py-3">
                            <h2 className="mb-4 text-sm">
                                Prioritized Recommendations
                            </h2>
                        </div>
                        <table className="data-table w-full text-sm">
                            <caption className="sr-only">
                                Prioritized recommendations, ranked by risk
                                reduction
                            </caption>
                            <thead className="border-b bg-muted/50">
                                <tr className="text-xs text-muted-foreground">
                                    <th
                                        scope="col"
                                        className="w-14 px-4 py-3 text-left font-medium"
                                    >
                                        Rank
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-4 py-3 text-left font-medium"
                                    >
                                        Rule Key
                                    </th>
                                    <th
                                        scope="col"
                                        className="w-24 px-4 py-3 text-left font-medium"
                                    >
                                        Severity
                                    </th>
                                    <th
                                        scope="col"
                                        className="w-20 px-4 py-3 text-right font-medium"
                                    >
                                        Risk Score
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-4 py-3 text-left font-medium"
                                    >
                                        Rationale
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-4 py-3 text-left font-medium"
                                    >
                                        Recommended Action
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {advisory.priorities.map((p) => (
                                    <tr
                                        key={p.rank}
                                        className="transition-colors hover:bg-muted/30"
                                    >
                                        <td className="px-4 py-3 font-medium tabular-nums">
                                            {p.rank}
                                        </td>
                                        <th
                                            scope="row"
                                            className="px-4 py-3 text-left font-mono text-xs font-normal"
                                        >
                                            {p.rule_key}
                                        </th>
                                        <td className="px-4 py-3">
                                            <Badge
                                                variant={severityVariant(
                                                    p.severity,
                                                )}
                                                className="capitalize"
                                            >
                                                {p.severity}
                                            </Badge>
                                        </td>
                                        <td className="px-4 py-3 text-right tabular-nums">
                                            {p.risk_reduction_score}
                                        </td>
                                        <td className="px-4 py-3 text-xs text-muted-foreground">
                                            {p.rationale}
                                        </td>
                                        <td className="px-4 py-3 text-xs">
                                            {p.recommended_action}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {advisory.priorities.length === 0 &&
                    advisory.status === 'completed' && (
                        <div className="rounded border p-8 text-center">
                            <p className="text-sm">
                                No priorities generated for this advisory.
                            </p>
                        </div>
                    )}
            </div>
        </AppLayout>
    );
}
