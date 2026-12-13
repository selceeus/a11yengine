import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import ScheduledScansController from '@/actions/App/Http/Controllers/Settings/ScheduledScansController';
import ScheduledScanForm from '@/components/scheduled-scan-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { useDialogFocusReturn } from '@/hooks/use-dialog-focus-return';
import AppLayout from '@/layouts/app-layout';
import { index as scheduledScansIndex } from '@/routes/scheduled-scans';
import type { BreadcrumbItem } from '@/types';

type SimpleProperty = {
    id: number;
    name: string;
    max_pages?: number;
    discover_sitemap?: boolean;
};
type Organization = { id: number; name: string };
type Property = { id: number; name: string; base_url: string };

type ScheduledScan = {
    id: number;
    type: 'once' | 'recurring';
    frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | null;
    is_active: boolean;
    next_run_at: string | null;
    last_run_at: string | null;
    run_time: string | null;
    scan_journey_id: number | null;
    journey_missing: boolean;
    pause_reason: string | null;
    journey: { id: number; name: string } | null;
    property: Property | null;
    organization: Organization | null;
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Scheduled Scans', href: scheduledScansIndex().url },
];

function frequencyLabel(scan: ScheduledScan): string {
    if (scan.type === 'once') return 'One-time';
    return scan.frequency
        ? scan.frequency.charAt(0).toUpperCase() + scan.frequency.slice(1)
        : '—';
}

export default function ScheduledScansIndex({
    scheduledScans: scans,
    properties,
}: {
    scheduledScans: ScheduledScan[];
    properties: SimpleProperty[];
}) {
    const { rememberOpener, restoreFocus } = useDialogFocusReturn();
    const [toggling, setToggling] = useState<number | null>(null);
    const [deleting, setDeleting] = useState<number | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);

    const [scheduleOpen, setScheduleOpen] = useState(false);

    function openScheduleDialog() {
        setScheduleOpen(true);
    }

    async function toggleScan(scan: ScheduledScan) {
        if (!scan.property) {
            setActionError(
                'This schedule has no property and cannot be changed.',
            );
            return;
        }
        setToggling(scan.id);
        setActionError(null);
        const csrfToken =
            document
                .querySelector('meta[name="csrf-token"]')
                ?.getAttribute('content') ?? '';
        try {
            const res = await fetch(
                `/api/properties/${scan.property.id}/scheduled-scan/${scan.id}/toggle`,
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
                only: ['scheduledScans'],
                onFinish: () => setToggling(null),
            });
        } catch (failure) {
            setActionError(
                failure instanceof Error
                    ? failure.message
                    : 'Could not change schedule.',
            );
            setToggling(null);
        }
    }

    async function deleteScheduledScan(scan: ScheduledScan) {
        if (
            !confirm(
                `Delete the schedule for "${scan.property?.name ?? `Schedule #${scan.id}`}"? This cannot be undone.`,
            )
        ) {
            return;
        }

        if (!scan.property) {
            setActionError(
                'This schedule has no property and cannot be deleted here.',
            );
            return;
        }
        setDeleting(scan.id);
        setActionError(null);

        const csrfToken =
            document
                .querySelector('meta[name="csrf-token"]')
                ?.getAttribute('content') ?? '';

        try {
            const res = await fetch(
                `/api/properties/${scan.property.id}/scheduled-scan/${scan.id}`,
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
                    `Could not delete schedule (HTTP ${res.status}).`,
                );
            }
            router.reload({
                only: ['scheduledScans'],
                onFinish: () => setDeleting(null),
            });
        } catch (failure) {
            setActionError(
                failure instanceof Error
                    ? failure.message
                    : 'Could not delete schedule.',
            );
            setDeleting(null);
        }
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Scheduled Scans" />

            <div className="flex flex-col gap-6 p-6">
                <div className="flex items-start justify-between gap-4">
                    <div>
                        <h1 className="mb-4 text-2xl font-bold">
                            Scheduled Scans
                        </h1>
                        <p className="text-sm">
                            View and manage all automated scan schedules across
                            your agency.
                        </p>
                    </div>
                    <Button
                        size="sm"
                        onClick={(event) => {
                            rememberOpener(event.currentTarget);
                            openScheduleDialog();
                        }}
                    >
                        Schedule Scan
                    </Button>
                </div>

                <p role="alert" className="text-sm text-destructive-foreground">
                    {actionError}
                </p>
                {scans.length === 0 ? (
                    <div className="rounded border px-6 py-10 text-center text-sm text-muted-foreground">
                        No scheduled scans configured. Open any property to
                        create one.
                    </div>
                ) : (
                    <div className="rounded border">
                        <table className="data-table w-full text-sm">
                            <thead className="border-b bg-muted/50">
                                <tr className="text-xs text-muted-foreground">
                                    <th className="px-4 py-3 text-left font-medium">
                                        Property
                                    </th>
                                    <th className="px-4 py-3 text-left font-medium">
                                        Organization
                                    </th>
                                    <th className="px-4 py-3 text-left font-medium">
                                        Frequency
                                    </th>
                                    <th className="px-4 py-3 text-left font-medium">
                                        Next Run
                                    </th>
                                    <th className="px-4 py-3 text-left font-medium">
                                        Last Run
                                    </th>
                                    <th className="px-4 py-3 text-left font-medium">
                                        Status
                                    </th>
                                    <th className="px-4 py-3 text-right font-medium">
                                        Actions
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {scans.map((scan) => (
                                    <tr
                                        key={scan.id}
                                        className="transition-colors hover:bg-muted/30"
                                    >
                                        <td className="px-4 py-3">
                                            {scan.property ? (
                                                <div className="space-y-0.5">
                                                    <div className="font-medium">
                                                        {scan.property.name}
                                                    </div>
                                                    <div className="font-mono text-xs text-muted-foreground">
                                                        {scan.property.base_url}
                                                    </div>
                                                    <div className="text-xs">
                                                        {scan.journey
                                                            ? `Journey: ${scan.journey.name}`
                                                            : scan.journey_missing
                                                              ? 'Journey unavailable'
                                                              : 'Full site'}
                                                    </div>
                                                </div>
                                            ) : (
                                                '—'
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-muted-foreground">
                                            {scan.organization?.name ?? '—'}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="capitalize">
                                                {frequencyLabel(scan)}
                                            </span>
                                            {scan.run_time && (
                                                <span className="ml-1 text-xs text-muted-foreground">
                                                    @ {scan.run_time}
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-muted-foreground">
                                            {scan.next_run_at
                                                ? new Date(
                                                      scan.next_run_at,
                                                  ).toLocaleString()
                                                : '—'}
                                        </td>
                                        <td className="px-4 py-3 text-muted-foreground">
                                            {scan.last_run_at
                                                ? new Date(
                                                      scan.last_run_at,
                                                  ).toLocaleString()
                                                : 'Never'}
                                        </td>
                                        <td className="px-4 py-3">
                                            <Badge
                                                variant={
                                                    scan.is_active
                                                        ? 'default'
                                                        : 'secondary'
                                                }
                                            >
                                                {scan.is_active
                                                    ? 'Active'
                                                    : 'Paused'}
                                            </Badge>
                                            {scan.pause_reason && (
                                                <p className="mt-1 text-xs">
                                                    {scan.pause_reason}
                                                </p>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <div className="flex items-center justify-end gap-3">
                                                <Link
                                                    href={
                                                        ScheduledScansController.show(
                                                            scan.id,
                                                        ).url
                                                    }
                                                    className="text-sm text-primary hover:underline"
                                                >
                                                    View
                                                </Link>
                                                {!scan.is_active &&
                                                (scan.pause_reason ||
                                                    scan.journey_missing) ? (
                                                    <Link
                                                        href={
                                                            ScheduledScansController.show(
                                                                scan.id,
                                                            ).url
                                                        }
                                                        className="text-sm text-primary hover:underline"
                                                    >
                                                        Review and resume
                                                    </Link>
                                                ) : (
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={
                                                            toggling ===
                                                                scan.id ||
                                                            deleting === scan.id
                                                        }
                                                        onClick={() =>
                                                            toggleScan(scan)
                                                        }
                                                    >
                                                        {toggling === scan.id
                                                            ? '…'
                                                            : scan.is_active
                                                              ? 'Pause'
                                                              : 'Resume'}
                                                    </Button>
                                                )}
                                                <Button
                                                    size="sm"
                                                    variant="destructive"
                                                    disabled={
                                                        toggling === scan.id ||
                                                        deleting === scan.id
                                                    }
                                                    onClick={() =>
                                                        deleteScheduledScan(
                                                            scan,
                                                        )
                                                    }
                                                >
                                                    {deleting === scan.id
                                                        ? '…'
                                                        : 'Delete'}
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
            <Dialog
                open={scheduleOpen}
                onOpenChange={(open) => {
                    if (!open) setScheduleOpen(false);
                }}
            >
                <DialogContent
                    className="max-h-[calc(100dvh-2rem)] max-w-md overflow-y-auto"
                    onCloseAutoFocus={restoreFocus}
                >
                    <DialogHeader>
                        <DialogTitle>Schedule a scan</DialogTitle>
                    </DialogHeader>

                    <ScheduledScanForm
                        properties={properties}
                        onSaved={() => {
                            setScheduleOpen(false);
                            router.reload({ only: ['scheduledScans'] });
                        }}
                        onCancel={() => setScheduleOpen(false)}
                    />
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}
