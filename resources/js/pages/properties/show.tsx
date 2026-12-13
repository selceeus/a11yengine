import { Head, Link, router, useForm, usePoll } from '@inertiajs/react';
import { useState, useEffect } from 'react';
import AccessibilityStatementController from '@/actions/App/Http/Controllers/AccessibilityStatementController';
import * as PropertyController from '@/actions/App/Http/Controllers/PropertyController';
import ScanController from '@/actions/App/Http/Controllers/ScanController';
import { PropertyRiskTrendsChart } from '@/components/charts/PropertyRiskTrendsChart';
import { PropertyScanActivityChart } from '@/components/charts/PropertyScanActivityChart';
import { ContentAuditPanel } from '@/components/ContentAuditPanel';
import { IssueClusterPanel } from '@/components/IssueClusterPanel';
import { RiskPriorityPanel } from '@/components/RiskPriorityPanel';
import { ScanStatusBadge } from '@/components/ScanStatusBadge';
import ScheduledScanForm, {
    type ScheduledScanDetails,
} from '@/components/scheduled-scan-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useDialogFocusReturn } from '@/hooks/use-dialog-focus-return';
import AppLayout from '@/layouts/app-layout';
import { SEVERITY_COLOURS } from '@/lib/scan-presentation';
import type { ScanStatus, SeverityRow } from '@/lib/scan-presentation';
import type { BreadcrumbItem } from '@/types';

type Organization = {
    id: number;
    name: string;
};

type Property = {
    id: number;
    name: string;
    base_url: string;
    industry: string | null;
    industry_label: string | null;
    legal_risk_level: 'high' | 'medium' | 'low' | null;
    status: string;
    scan_config?: {
        max_pages?: number;
        discover_sitemap?: boolean;
    } | null;
    organization: Organization | null;
};

type Scan = {
    id: number;
    status: ScanStatus;
    pages_scanned: number | null;
    pages_discovered: number | null;
    total_violations: number | null;
    created_at: string;
};

type LighthouseAverages = {
    performance_score: number;
    accessibility_score: number;
    best_practices_score: number;
    seo_score: number;
} | null;

type ScheduleDialogState =
    | { open: false }
    | { open: true; mode: 'create' | 'edit' };

type LighthouseOverviewAverages = {
    performance: number | null;
    accessibility: number | null;
    best_practices: number | null;
    seo: number | null;
};

type OverviewState =
    | { open: false }
    | { open: true; scanId: number; loading: true }
    | {
          open: true;
          scanId: number;
          loading: false;
          severityBreakdown: SeverityRow[];
          lighthouseAverages: LighthouseOverviewAverages | null;
      };

export default function Show({
    property,
    recentScans,
    lighthouseAverages,
    severityBreakdown,
    topRules,
    scheduledScan,
    latestExperienceScore,
    experienceScoreDelta,
    canManageAccessibilityStatement,
}: {
    property: Property;
    recentScans: Scan[];
    lighthouseAverages: LighthouseAverages;
    severityBreakdown: SeverityRow[];
    topRules: Record<string, number>;
    scheduledScan: ScheduledScanDetails | null;
    latestExperienceScore: number | null;
    experienceScoreDelta: number | null;
    canManageAccessibilityStatement: boolean;
}) {
    const { rememberOpener, restoreFocus } = useDialogFocusReturn();
    const { delete: destroy, processing } = useForm();
    const [overview, setOverview] = useState<OverviewState>({ open: false });
    const hasActiveScans = recentScans.some(
        (s) => s.status === 'pending' || s.status === 'running',
    );
    const { start, stop } = usePoll(
        3000,
        {
            only: [
                'recentScans',
                'lighthouseAverages',
                'severityBreakdown',
                'topRules',
                'latestExperienceScore',
                'experienceScoreDelta',
            ],
        },
        { autoStart: false },
    );
    useEffect(() => {
        if (hasActiveScans) {
            start();
            return () => stop();
        }
    }, [hasActiveScans, start, stop]);
    const [scheduleDialog, setScheduleDialog] = useState<ScheduleDialogState>({
        open: false,
    });
    const [scheduleRemoveConfirm, setScheduleRemoveConfirm] = useState(false);
    const [scheduleRemoving, setScheduleRemoving] = useState(false);
    const [scheduleError, setScheduleError] = useState<string | null>(null);
    const [scheduleToggling, setScheduleToggling] = useState(false);

    function openScheduleDialog(mode: 'create' | 'edit') {
        setScheduleError(null);
        setScheduleRemoveConfirm(false);
        setScheduleDialog({ open: true, mode });
    }

    async function removeSchedule() {
        if (!scheduledScan) return;
        setScheduleRemoving(true);
        setScheduleError(null);

        const csrfToken =
            document
                .querySelector('meta[name="csrf-token"]')
                ?.getAttribute('content') ?? '';

        try {
            const res = await fetch(
                `/api/properties/${property.id}/scheduled-scan/${scheduledScan.id}`,
                {
                    method: 'DELETE',
                    headers: {
                        'X-Requested-With': 'XMLHttpRequest',
                        'X-CSRF-TOKEN': csrfToken,
                    },
                },
            );
            if (!res.ok) {
                throw new Error(
                    `Could not remove schedule (HTTP ${res.status}).`,
                );
            }
            setScheduleDialog({ open: false });
            router.reload({
                only: ['scheduledScan'],
                onFinish: () => setScheduleRemoving(false),
            });
        } catch (failure) {
            setScheduleError(
                failure instanceof Error
                    ? failure.message
                    : 'Could not remove schedule.',
            );
            setScheduleRemoving(false);
        }
    }

    async function toggleSchedule() {
        if (!scheduledScan) return;
        setScheduleToggling(true);
        setScheduleError(null);

        const csrfToken =
            document
                .querySelector('meta[name="csrf-token"]')
                ?.getAttribute('content') ?? '';

        try {
            const res = await fetch(
                `/api/properties/${property.id}/scheduled-scan/${scheduledScan.id}/toggle`,
                {
                    method: 'PATCH',
                    headers: {
                        'X-Requested-With': 'XMLHttpRequest',
                        'X-CSRF-TOKEN': csrfToken,
                    },
                },
            );
            if (!res.ok) {
                const json: { message?: string } | null = await res
                    .json()
                    .catch(() => null);
                throw new Error(
                    json?.message ??
                        `Could not change schedule (HTTP ${res.status}).`,
                );
            }
            router.reload({
                only: ['scheduledScan'],
                onFinish: () => setScheduleToggling(false),
            });
        } catch (failure) {
            setScheduleError(
                failure instanceof Error
                    ? failure.message
                    : 'Could not change schedule.',
            );
            setScheduleToggling(false);
        }
    }

    async function openOverview(scan: Scan) {
        setOverview({ open: true, scanId: scan.id, loading: true });

        const res = await fetch(`/api/scans/${scan.id}/overview`, {
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
        });
        const json = await res.json();

        setOverview((current) =>
            current.open && current.scanId === scan.id
                ? {
                      open: true,
                      scanId: scan.id,
                      loading: false,
                      severityBreakdown: json.severityBreakdown,
                      lighthouseAverages: json.lighthouseAverages,
                  }
                : current,
        );
    }

    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Properties', href: PropertyController.index().url },
        {
            title: property.name,
            href: PropertyController.show(property.id).url,
        },
    ];

    function handleDelete() {
        if (!confirm(`Delete "${property.name}"? This cannot be undone.`))
            return;
        destroy(PropertyController.destroy(property.id).url);
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={property.name} />

            <div className="flex flex-col gap-4 p-6">
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                        <h1 className="mb-4 text-2xl font-bold">
                            {property.name}
                        </h1>
                        <a
                            href={property.base_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-sm text-muted-foreground hover:underline"
                        >
                            {property.base_url}
                        </a>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {canManageAccessibilityStatement && (
                            <Button variant="outline" asChild>
                                <Link
                                    href={AccessibilityStatementController.show.url(
                                        { property: property.id },
                                    )}
                                >
                                    Accessibility statement
                                </Link>
                            </Button>
                        )}
                        <Button variant="outline" asChild>
                            <Link
                                className="cursor-pointer"
                                href={PropertyController.edit(property.id).url}
                            >
                                Edit
                            </Link>
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={handleDelete}
                            disabled={processing}
                            className="cursor-pointer"
                        >
                            Delete
                        </Button>
                    </div>
                </div>

                {/* Scores & Metadata — 3-column grid */}
                <div className="grid gap-4 sm:grid-cols-3">
                    {/* Col 1: Property meta */}
                    <div className="bg-card p-4">
                        <h2 className="mb-4 text-sm">Property</h2>
                        <dl className="space-y-2 text-sm">
                            <div className="flex items-center justify-between gap-2">
                                <dt className="text-muted-foreground">
                                    Organisation
                                </dt>
                                <dd className="font-medium">
                                    {property.organization?.name ?? '—'}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <dt className="text-muted-foreground">
                                    Status
                                </dt>
                                <dd className="font-medium capitalize">
                                    {property.status}
                                </dd>
                            </div>
                            {property.industry_label && (
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-muted-foreground">
                                        Industry
                                    </dt>
                                    <dd className="flex items-center gap-1.5">
                                        <span className="font-medium">
                                            {property.industry_label}
                                        </span>
                                        {property.legal_risk_level && (
                                            <Badge
                                                variant={
                                                    property.legal_risk_level ===
                                                    'high'
                                                        ? 'destructive'
                                                        : property.legal_risk_level ===
                                                            'medium'
                                                          ? 'default'
                                                          : 'secondary'
                                                }
                                                className="text-xs capitalize"
                                            >
                                                {property.legal_risk_level} risk
                                            </Badge>
                                        )}
                                    </dd>
                                </div>
                            )}
                        </dl>
                    </div>

                    {/* Col 2: Experience Score */}
                    <div className="bg-card p-4">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="mb-4 text-sm">Experience Score</h2>
                            {experienceScoreDelta !== null && (
                                <span
                                    className={`text-xs font-medium tabular-nums ${
                                        experienceScoreDelta > 0
                                            ? 'text-green-600'
                                            : experienceScoreDelta < 0
                                              ? 'text-red-600'
                                              : 'text-muted-foreground'
                                    }`}
                                >
                                    {experienceScoreDelta > 0
                                        ? '↑'
                                        : experienceScoreDelta < 0
                                          ? '↓'
                                          : '→'}{' '}
                                    {Math.abs(experienceScoreDelta).toFixed(1)}{' '}
                                    vs. last scan
                                </span>
                            )}
                        </div>
                        {latestExperienceScore !== null ? (
                            <>
                                <GaugeCard
                                    label="Composite (0–100)"
                                    score={Math.round(latestExperienceScore)}
                                />
                                <p className="mt-2 text-xs text-muted-foreground">
                                    A11y 40% · Perf 25% · Tech 20% · SEO 15%
                                </p>
                            </>
                        ) : (
                            <p className="text-sm">No score yet.</p>
                        )}
                    </div>

                    {/* Col 3: Lighthouse averages (compact list) */}
                    <div className="bg-card p-4">
                        <h2 className="mb-4 text-sm">Lighthouse averages</h2>
                        {lighthouseAverages ? (
                            <div className="space-y-2.5">
                                {(
                                    [
                                        {
                                            label: 'Performance',
                                            score: lighthouseAverages.performance_score,
                                        },
                                        {
                                            label: 'Accessibility',
                                            score: lighthouseAverages.accessibility_score,
                                        },
                                        {
                                            label: 'Best Practices',
                                            score: lighthouseAverages.best_practices_score,
                                        },
                                        {
                                            label: 'SEO',
                                            score: lighthouseAverages.seo_score,
                                        },
                                    ] as { label: string; score: number }[]
                                ).map(({ label, score }) => {
                                    const pct = Math.max(
                                        0,
                                        Math.min(100, score ?? 0),
                                    );
                                    const colour =
                                        score === null
                                            ? 'bg-slate-300'
                                            : score >= 90
                                              ? 'bg-green-500'
                                              : score >= 50
                                                ? 'bg-orange-500'
                                                : 'bg-red-500';
                                    const textColour =
                                        score === null
                                            ? 'text-muted-foreground'
                                            : score >= 90
                                              ? 'text-green-600'
                                              : score >= 50
                                                ? 'text-orange-500'
                                                : 'text-red-600';
                                    return (
                                        <div
                                            key={label}
                                            className="flex items-center gap-3 text-xs"
                                        >
                                            <span className="w-24 shrink-0 text-muted-foreground">
                                                {label}
                                            </span>
                                            <div className="h-1.5 flex-1 overflow-hidden bg-muted">
                                                <div
                                                    className={`h-1.5 ${colour}`}
                                                    style={{ width: `${pct}%` }}
                                                />
                                            </div>
                                            <span
                                                className={`w-6 shrink-0 text-right font-medium tabular-nums ${textColour}`}
                                            >
                                                {score ?? '—'}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <p className="text-sm">No Lighthouse data yet.</p>
                        )}
                    </div>
                </div>

                {/* Violations by severity & top rules */}
                {severityBreakdown.length > 0 && (
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="bg-card p-4">
                            <h2 className="mb-4 text-sm">
                                Violations by Severity (Avg)
                            </h2>
                            <div className="space-y-6">
                                {severityBreakdown.map((row) => {
                                    const total = severityBreakdown.reduce(
                                        (s, r) => s + r.count,
                                        0,
                                    );
                                    const pct =
                                        total > 0
                                            ? Math.round(
                                                  (row.count / total) * 100,
                                              )
                                            : 0;
                                    return (
                                        <div key={row.severity}>
                                            <div className="mb-1 flex justify-between text-xs">
                                                <span className="capitalize">
                                                    {row.severity}
                                                </span>
                                                <span className="text-muted-foreground tabular-nums">
                                                    {row.count} ({pct}%)
                                                </span>
                                            </div>
                                            <div className="h-1.5 w-full overflow-hidden bg-muted">
                                                <div
                                                    className={`h-1.5 ${SEVERITY_COLOURS[row.severity]}`}
                                                    style={{ width: `${pct}%` }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                        <div className="bg-card p-4">
                            <h2 className="mb-4 text-sm">
                                Top Violated Rules (Avg)
                            </h2>
                            <ol className="space-y-1">
                                {Object.entries(topRules).map(
                                    ([rule, count], i) => (
                                        <li
                                            key={rule}
                                            className="flex items-center gap-2 text-xs"
                                        >
                                            <span className="w-4 shrink-0 text-right text-muted-foreground tabular-nums">
                                                {i + 1}.
                                            </span>
                                            <span className="flex-1 truncate font-mono">
                                                {rule}
                                            </span>
                                            <span className="font-medium tabular-nums">
                                                {count}
                                            </span>
                                        </li>
                                    ),
                                )}
                            </ol>
                        </div>
                    </div>
                )}

                {/* Charts */}
                <div className="grid gap-4 md:grid-cols-2">
                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle as="h2" className="text-sm">
                                Scan Activity
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <PropertyScanActivityChart
                                propertyId={property.id}
                            />
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle as="h2" className="text-sm">
                                Property Risk Trends
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <PropertyRiskTrendsChart propertyId={property.id} />
                        </CardContent>
                    </Card>
                </div>

                {/* Analysis — tabbed to avoid stacking */}
                <Card>
                    <Tabs defaultValue="clusters">
                        <CardHeader className="pb-0">
                            <TabsList>
                                <TabsTrigger value="clusters">
                                    Issue Clusters
                                </TabsTrigger>
                                <TabsTrigger value="risk">
                                    Risk Advisory
                                </TabsTrigger>
                                <TabsTrigger value="content">
                                    Content Audit
                                </TabsTrigger>
                            </TabsList>
                        </CardHeader>
                        <CardContent className="pt-4">
                            <TabsContent
                                value="clusters"
                                className="mt-0 data-[state=inactive]:hidden"
                                forceMount
                            >
                                <IssueClusterPanel propertyId={property.id} />
                            </TabsContent>
                            <TabsContent
                                value="risk"
                                className="mt-0 data-[state=inactive]:hidden"
                                forceMount
                            >
                                <RiskPriorityPanel propertyId={property.id} />
                            </TabsContent>
                            <TabsContent
                                value="content"
                                className="mt-0 data-[state=inactive]:hidden"
                                forceMount
                            >
                                <ContentAuditPanel propertyId={property.id} />
                            </TabsContent>
                        </CardContent>
                    </Tabs>
                </Card>

                {/* Recent scans */}
                <div className="border">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
                        <h2 className="mb-4 text-sm">Recent scans</h2>
                        <div className="flex flex-wrap items-center gap-3">
                            {scheduledScan ? (
                                <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                                    <Badge
                                        variant={
                                            scheduledScan.is_active
                                                ? 'default'
                                                : 'secondary'
                                        }
                                        className="text-xs"
                                    >
                                        {scheduledScan.is_active
                                            ? 'Active'
                                            : 'Paused'}
                                    </Badge>
                                    <span>
                                        {scheduledScan.journey
                                            ? `Journey: ${scheduledScan.journey.name}`
                                            : scheduledScan.journey_missing
                                              ? 'Journey unavailable'
                                              : 'Full site'}
                                    </span>
                                    <span>
                                        Next:{' '}
                                        <span className="font-medium text-foreground">
                                            {scheduledScan.next_run_at
                                                ? new Date(
                                                      scheduledScan.next_run_at,
                                                  ).toLocaleString()
                                                : '—'}
                                        </span>
                                        {scheduledScan.frequency && (
                                            <span className="ml-1 capitalize">
                                                · {scheduledScan.frequency}
                                            </span>
                                        )}
                                    </span>
                                    {scheduledScan.last_run_at && (
                                        <span className="hidden sm:inline">
                                            Last:{' '}
                                            <span className="font-medium text-foreground">
                                                {new Date(
                                                    scheduledScan.last_run_at,
                                                ).toLocaleString()}
                                            </span>
                                        </span>
                                    )}
                                    {((!scheduledScan.pause_reason &&
                                        !scheduledScan.journey_missing) ||
                                        scheduledScan.is_active) && (
                                        <button
                                            onClick={toggleSchedule}
                                            disabled={scheduleToggling}
                                            className="text-primary hover:underline disabled:opacity-50"
                                        >
                                            {scheduleToggling
                                                ? '…'
                                                : scheduledScan.is_active
                                                  ? 'Pause'
                                                  : 'Resume'}
                                        </button>
                                    )}
                                    <button
                                        onClick={(event) => {
                                            rememberOpener(event.currentTarget);
                                            openScheduleDialog('edit');
                                        }}
                                        className="text-primary hover:underline"
                                    >
                                        {!scheduledScan.is_active &&
                                        (scheduledScan.pause_reason ||
                                            scheduledScan.journey_missing)
                                            ? 'Review and resume'
                                            : 'Edit'}
                                    </button>
                                </div>
                            ) : (
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={(event) => {
                                        rememberOpener(event.currentTarget);
                                        openScheduleDialog('create');
                                    }}
                                >
                                    Schedule scan
                                </Button>
                            )}
                            <Button size="sm" asChild>
                                <Link href={ScanController.index().url}>
                                    Run scan
                                </Link>
                            </Button>
                        </div>
                    </div>
                    {scheduledScan?.pause_reason && (
                        <p className="px-4 pt-3 text-sm">
                            {scheduledScan.pause_reason}
                        </p>
                    )}
                    {!scheduleDialog.open && (
                        <p
                            role="alert"
                            className="px-4 text-sm text-destructive-foreground"
                        >
                            {scheduleError}
                        </p>
                    )}
                    <table className="data-table w-full text-sm">
                        <caption className="sr-only">
                            Recent scans for this property
                        </caption>
                        <thead className="border-b bg-muted/50">
                            <tr className="text-xs text-muted-foreground">
                                <th
                                    scope="col"
                                    className="px-4 py-3 text-left font-medium"
                                >
                                    Status
                                </th>
                                <th
                                    scope="col"
                                    className="px-4 py-3 text-right font-medium"
                                >
                                    Pages
                                </th>
                                <th
                                    scope="col"
                                    className="px-4 py-3 text-right font-medium"
                                >
                                    Violations
                                </th>
                                <th
                                    scope="col"
                                    className="px-4 py-3 text-left font-medium"
                                >
                                    Started
                                </th>
                                <th scope="col" className="px-4 py-3">
                                    <span className="sr-only">Actions</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {recentScans.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={5}
                                        className="px-4 py-10 text-center text-sm text-muted-foreground"
                                    >
                                        No scans yet.
                                    </td>
                                </tr>
                            ) : (
                                recentScans.map((scan) => (
                                    <tr
                                        key={scan.id}
                                        className="transition-colors hover:bg-muted/30"
                                    >
                                        <td className="px-4 py-3">
                                            <ScanStatusBadge
                                                status={scan.status}
                                            />
                                        </td>
                                        <td className="px-4 py-3 text-right text-muted-foreground tabular-nums">
                                            {(scan.status === 'running' ||
                                                scan.status === 'pending') &&
                                            scan.pages_discovered != null &&
                                            scan.pages_scanned != null ? (
                                                <div className="space-y-1">
                                                    <div className="text-xs">
                                                        {scan.pages_scanned}/
                                                        {scan.pages_discovered}
                                                        <span className="ml-1 font-medium text-primary">
                                                            {Math.round(
                                                                (scan.pages_scanned /
                                                                    scan.pages_discovered) *
                                                                    100,
                                                            )}
                                                            %
                                                        </span>
                                                    </div>
                                                    <div className="h-1.5 w-full overflow-hidden bg-muted">
                                                        <div
                                                            className="h-full bg-primary transition-all"
                                                            style={{
                                                                width: `${Math.round((scan.pages_scanned / scan.pages_discovered) * 100)}%`,
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                            ) : (
                                                (scan.pages_scanned ?? '—')
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-right text-muted-foreground tabular-nums">
                                            {scan.total_violations ?? '—'}
                                        </td>
                                        <td className="px-4 py-3 text-muted-foreground">
                                            {new Date(
                                                scan.created_at,
                                            ).toLocaleString()}
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <div className="flex items-center justify-end gap-3">
                                                <button
                                                    onClick={(event) => {
                                                        rememberOpener(
                                                            event.currentTarget,
                                                        );
                                                        openOverview(scan);
                                                    }}
                                                    className="text-sm text-primary hover:underline"
                                                >
                                                    Overview
                                                </button>
                                                <Link
                                                    href={
                                                        ScanController.show(
                                                            scan.id,
                                                        ).url
                                                    }
                                                    className="text-sm text-primary hover:underline"
                                                >
                                                    View
                                                </Link>
                                                {scan.status ===
                                                    'completed' && (
                                                    <Link
                                                        href={`/scans/${scan.id}/diff`}
                                                        className="text-sm text-primary hover:underline"
                                                    >
                                                        Compare
                                                    </Link>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                <div className="text-sm">
                    <Link
                        href={PropertyController.index().url}
                        className="text-primary hover:underline"
                    >
                        ← Back to properties
                    </Link>
                </div>
            </div>

            {/* Scan Overview Dialog */}
            <Dialog
                open={overview.open}
                onOpenChange={(open) => {
                    if (!open) setOverview({ open: false });
                }}
            >
                <DialogContent
                    className="max-w-2xl sm:max-w-2xl"
                    onCloseAutoFocus={restoreFocus}
                >
                    <DialogHeader>
                        <DialogTitle>Scan Overview</DialogTitle>
                    </DialogHeader>

                    {overview.open && overview.loading && (
                        <div className="flex items-center justify-center py-10">
                            <Spinner className="h-6 w-6" />
                        </div>
                    )}

                    {overview.open && !overview.loading && (
                        <div className="flex flex-col gap-6">
                            <div>
                                <h3 className="mb-3 text-sm font-semibold">
                                    Lighthouse Averages
                                </h3>
                                {overview.lighthouseAverages ? (
                                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                                        <GaugeCard
                                            label="Performance"
                                            score={
                                                overview.lighthouseAverages
                                                    .performance
                                            }
                                        />
                                        <GaugeCard
                                            label="Accessibility"
                                            score={
                                                overview.lighthouseAverages
                                                    .accessibility
                                            }
                                        />
                                        <GaugeCard
                                            label="Best Practices"
                                            score={
                                                overview.lighthouseAverages
                                                    .best_practices
                                            }
                                        />
                                        <GaugeCard
                                            label="SEO"
                                            score={
                                                overview.lighthouseAverages.seo
                                            }
                                        />
                                    </div>
                                ) : (
                                    <p className="text-sm">
                                        No Lighthouse data available.
                                    </p>
                                )}
                            </div>

                            <div>
                                <h3 className="mb-3 text-sm font-semibold">
                                    WCAG Violations by Severity
                                </h3>
                                {overview.severityBreakdown.length > 0 ? (
                                    <div className="space-y-2">
                                        {overview.severityBreakdown.map(
                                            (row) => {
                                                const total =
                                                    overview.severityBreakdown.reduce(
                                                        (s, r) => s + r.count,
                                                        0,
                                                    );
                                                const pct =
                                                    total > 0
                                                        ? Math.round(
                                                              (row.count /
                                                                  total) *
                                                                  100,
                                                          )
                                                        : 0;
                                                return (
                                                    <div key={row.severity}>
                                                        <div className="mb-1 flex justify-between text-xs">
                                                            <span className="capitalize">
                                                                {row.severity}
                                                            </span>
                                                            <span className="text-muted-foreground tabular-nums">
                                                                {row.count} (
                                                                {pct}%)
                                                            </span>
                                                        </div>
                                                        <div className="h-2 w-full overflow-hidden bg-muted">
                                                            <div
                                                                className={`h-2 ${SEVERITY_COLOURS[row.severity]}`}
                                                                style={{
                                                                    width: `${pct}%`,
                                                                }}
                                                            />
                                                        </div>
                                                    </div>
                                                );
                                            },
                                        )}
                                    </div>
                                ) : (
                                    <p className="text-sm">
                                        No violation data available.
                                    </p>
                                )}
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {/* Schedule Scan Dialog */}
            <Dialog
                open={scheduleDialog.open}
                onOpenChange={(open) => {
                    if (!open) setScheduleDialog({ open: false });
                }}
            >
                <DialogContent
                    className="max-h-[calc(100dvh-2rem)] max-w-md overflow-y-auto"
                    onCloseAutoFocus={restoreFocus}
                >
                    <DialogHeader>
                        <DialogTitle>
                            {scheduleDialog.open &&
                            scheduleDialog.mode === 'edit'
                                ? 'Update scheduled scan'
                                : 'Schedule a scan'}
                        </DialogTitle>
                    </DialogHeader>

                    <ScheduledScanForm
                        key={
                            scheduleDialog.open &&
                            scheduleDialog.mode === 'edit'
                                ? `edit-${scheduledScan?.id ?? ''}`
                                : 'create'
                        }
                        propertyId={property.id}
                        defaultScanConfig={property.scan_config}
                        schedule={
                            scheduleDialog.open &&
                            scheduleDialog.mode === 'edit'
                                ? (scheduledScan ?? undefined)
                                : undefined
                        }
                        onSaved={() => {
                            setScheduleDialog({ open: false });
                            router.reload({ only: ['scheduledScan'] });
                        }}
                        onCancel={() => setScheduleDialog({ open: false })}
                    />
                    {scheduleDialog.open && scheduleDialog.mode === 'edit' && (
                        <div className="flex flex-wrap items-center gap-2 border-t pt-4">
                            {!scheduleRemoveConfirm ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        setScheduleRemoveConfirm(true)
                                    }
                                >
                                    Remove schedule
                                </Button>
                            ) : (
                                <>
                                    <span className="text-sm">
                                        Remove this schedule?
                                    </span>
                                    <Button
                                        type="button"
                                        variant="destructive"
                                        size="sm"
                                        disabled={scheduleRemoving}
                                        onClick={removeSchedule}
                                    >
                                        {scheduleRemoving
                                            ? 'Removing…'
                                            : 'Confirm removal'}
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() =>
                                            setScheduleRemoveConfirm(false)
                                        }
                                    >
                                        Cancel removal
                                    </Button>
                                </>
                            )}
                        </div>
                    )}
                    <p
                        role="alert"
                        className="text-sm text-destructive-foreground"
                    >
                        {scheduleError}
                    </p>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}

function GaugeCard({ label, score }: { label: string; score: number | null }) {
    const pct = score !== null ? Math.max(0, Math.min(100, score)) : 0;

    const barColour =
        score === null
            ? 'bg-slate-300'
            : score >= 90
              ? 'bg-green-500'
              : score >= 50
                ? 'bg-orange-500'
                : 'bg-red-500';

    const textColour =
        score === null
            ? 'text-muted-foreground'
            : score >= 90
              ? 'text-green-600'
              : score >= 50
                ? 'text-orange-500'
                : 'text-red-600';

    return (
        <div className="flex flex-col gap-2 bg-card">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p
                className={`text-2xl leading-none font-bold tabular-nums ${textColour}`}
            >
                {score ?? '—'}
            </p>
            <div className="h-2 w-full overflow-hidden bg-muted">
                <div
                    className={`h-2 transition-all ${barColour}`}
                    style={{ width: `${pct}%` }}
                />
            </div>
        </div>
    );
}
