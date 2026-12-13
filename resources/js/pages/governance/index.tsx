import { Head, Link, router, useForm } from '@inertiajs/react';
import { Plus, ScrollText, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import AppLayout from '@/layouts/app-layout';
import type { BreadcrumbItem } from '@/types';

type Property = { id: number; name: string; base_url: string };

type ReportSummary = {
    id: number;
    report_scope: 'property' | 'agency';
    period_from: string;
    period_to: string;
    status: 'pending' | 'processing' | 'completed' | 'failed';
    is_scheduled: boolean;
    generated_at: string | null;
    error_message: string | null;
    property: Property | null;
};

type PageProps = {
    reports: ReportSummary[];
    properties: Property[];
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Governance', href: '/governance' },
];

function statusVariant(
    status: ReportSummary['status'],
): 'default' | 'secondary' | 'destructive' | 'outline' {
    switch (status) {
        case 'completed':
            return 'default';
        case 'processing':
        case 'pending':
            return 'secondary';
        case 'failed':
            return 'destructive';
    }
}

function today(): string {
    return new Date().toISOString().split('T')[0];
}

function sevenDaysAgo(): string {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().split('T')[0];
}

export default function Index({ reports, properties }: PageProps) {
    const [dialogOpen, setDialogOpen] = useState(false);
    const [deletingId, setDeletingId] = useState<number | null>(null);
    const [reportSearch, setReportSearch] = useState('');
    const [propertyFilter, setPropertyFilter] = useState('all');
    const [scopeFilter, setScopeFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');
    const [filterAnnouncement, setFilterAnnouncement] = useState('');
    const searchRef = useRef<HTMLInputElement>(null);
    const previousFilterSignature = useRef(
        JSON.stringify(['', 'all', 'all', 'all']),
    );
    const pendingClearAnnouncement = useRef(false);

    const { data, setData, post, processing, errors, reset } = useForm({
        report_scope: 'property' as 'property' | 'agency',
        property_id: '' as string,
        period_from: sevenDaysAgo(),
        period_to: today(),
    });

    function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        post('/governance', {
            onSuccess: () => {
                setDialogOpen(false);
                reset();
            },
        });
    }

    function handleDelete(id: number) {
        if (!confirm('Delete this governance report? This cannot be undone.'))
            return;
        setDeletingId(id);
        router.delete(`/governance/${id}`, {
            onFinish: () => setDeletingId(null),
        });
    }

    const filteredReports = useMemo(() => {
        const query = reportSearch.trim().toLocaleLowerCase();

        return reports.filter((report) => {
            const scopeName = report.property?.name ?? 'Agency-wide';
            const matchesSearch =
                !query ||
                [
                    scopeName,
                    report.property?.base_url ?? '',
                    report.period_from,
                    report.period_to,
                ].some((value) => value.toLocaleLowerCase().includes(query));

            return (
                matchesSearch &&
                (propertyFilter === 'all' ||
                    String(report.property?.id) === propertyFilter) &&
                (scopeFilter === 'all' ||
                    report.report_scope === scopeFilter) &&
                (statusFilter === 'all' || report.status === statusFilter)
            );
        });
    }, [reports, reportSearch, propertyFilter, scopeFilter, statusFilter]);
    const hasFilters =
        Boolean(reportSearch.trim()) ||
        propertyFilter !== 'all' ||
        scopeFilter !== 'all' ||
        statusFilter !== 'all';
    const filterSignature = JSON.stringify([
        reportSearch,
        propertyFilter,
        scopeFilter,
        statusFilter,
    ]);
    const agencyReports = filteredReports.filter(
        (r) => r.report_scope === 'agency',
    );
    const propertyReports = filteredReports.filter(
        (r) => r.report_scope === 'property',
    );

    useEffect(() => {
        const filtersChanged =
            previousFilterSignature.current !== filterSignature;
        previousFilterSignature.current = filterSignature;
        if (filtersChanged) {
            pendingClearAnnouncement.current = !hasFilters;
        }
        if (!hasFilters && !pendingClearAnnouncement.current) {
            return;
        }
        const timeout = window.setTimeout(() => {
            pendingClearAnnouncement.current = false;
            const details = [
                reportSearch.trim() && `search: ${reportSearch.trim()}`,
                propertyFilter !== 'all' &&
                    `property: ${properties.find((property) => String(property.id) === propertyFilter)?.name ?? propertyFilter}`,
                scopeFilter !== 'all' &&
                    `scope: ${scopeFilter === 'agency' ? 'agency-wide' : 'property'}`,
                statusFilter !== 'all' && `status: ${statusFilter}`,
            ]
                .filter(Boolean)
                .join(', ');
            setFilterAnnouncement(
                `${filteredReports.length} ${filteredReports.length === 1 ? 'report' : 'reports'} found. ${details ? `Filters: ${details}.` : 'All filters cleared.'}`,
            );
        }, 500);
        return () => window.clearTimeout(timeout);
    }, [
        filteredReports.length,
        reportSearch,
        propertyFilter,
        scopeFilter,
        statusFilter,
        properties,
        filterSignature,
        hasFilters,
    ]);

    function renderReportTable(rows: ReportSummary[], caption: string) {
        return (
            <div
                role="region"
                aria-label={caption}
                tabIndex={0}
                className="overflow-x-auto rounded border"
            >
                <table className="data-table w-full text-sm">
                    <caption className="sr-only">{caption}</caption>
                    <thead className="border-b bg-muted/50">
                        <tr className="text-xs text-muted-foreground">
                            <th
                                scope="col"
                                className="px-4 py-3 text-left font-medium"
                            >
                                Scope
                            </th>
                            <th
                                scope="col"
                                className="px-4 py-3 text-left font-medium"
                            >
                                Period
                            </th>
                            <th
                                scope="col"
                                className="px-4 py-3 text-left font-medium"
                            >
                                Status
                            </th>
                            <th
                                scope="col"
                                className="px-4 py-3 text-left font-medium"
                            >
                                Generated
                            </th>
                            <th scope="col" className="px-4 py-3">
                                <span className="sr-only">Actions</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {rows.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={5}
                                    className="px-4 py-10 text-center text-sm text-muted-foreground"
                                >
                                    {hasFilters ? (
                                        'No reports match your filters.'
                                    ) : (
                                        <>
                                            No reports yet. Click
                                            &ldquo;Generate Report&rdquo; to
                                            create one.
                                        </>
                                    )}
                                </td>
                            </tr>
                        ) : (
                            rows.map((report) => (
                                <tr
                                    key={report.id}
                                    className="hover:bg-muted/30"
                                >
                                    <th
                                        scope="row"
                                        className="px-4 py-3 text-left font-normal"
                                    >
                                        {report.property ? (
                                            <div>
                                                <p className="font-medium">
                                                    {report.property.name}
                                                </p>
                                                <p className="text-xs text-muted-foreground">
                                                    {report.property.base_url}
                                                </p>
                                            </div>
                                        ) : (
                                            <span className="font-medium text-muted-foreground">
                                                Agency-wide
                                            </span>
                                        )}
                                    </th>
                                    <td className="px-4 py-3 text-muted-foreground">
                                        {report.period_from} &rarr;{' '}
                                        {report.period_to}
                                    </td>
                                    <td className="px-4 py-3">
                                        <Badge
                                            variant={statusVariant(
                                                report.status,
                                            )}
                                            className="capitalize"
                                        >
                                            {report.status}
                                        </Badge>
                                        {report.is_scheduled && (
                                            <span className="ml-2 text-xs text-muted-foreground">
                                                scheduled
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 text-muted-foreground">
                                        {report.generated_at
                                            ? new Date(
                                                  report.generated_at,
                                              ).toLocaleDateString()
                                            : '—'}
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center justify-end gap-3">
                                            {report.status === 'completed' && (
                                                <Link
                                                    href={`/governance/${report.id}`}
                                                    className="text-sm text-primary hover:underline"
                                                >
                                                    View
                                                </Link>
                                            )}
                                            <button
                                                onClick={() =>
                                                    handleDelete(report.id)
                                                }
                                                disabled={
                                                    deletingId === report.id
                                                }
                                                className="text-muted-foreground hover:text-destructive disabled:opacity-50"
                                                aria-label={
                                                    deletingId === report.id
                                                        ? 'Deleting report'
                                                        : 'Delete report'
                                                }
                                            >
                                                {deletingId === report.id ? (
                                                    <Spinner
                                                        role={undefined}
                                                        aria-label={undefined}
                                                        aria-hidden="true"
                                                        className="h-4 w-4"
                                                    />
                                                ) : (
                                                    <Trash2
                                                        aria-hidden="true"
                                                        className="h-4 w-4"
                                                    />
                                                )}
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        );
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Governance Reports" />

            <div className="flex flex-col gap-6 p-6">
                {/* Page header */}
                <div className="flex items-start justify-between gap-4">
                    <div>
                        <h1 className="mb-4 text-2xl font-bold">
                            Governance Reports
                        </h1>
                        <p className="text-sm">
                            Executive-ready accessibility governance reports
                            with generated narratives, risk trends, and
                            traceable recommendations.
                        </p>
                    </div>

                    <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                        <DialogTrigger asChild>
                            <Button size="sm">
                                <Plus className="mr-1.5 h-4 w-4" />
                                Generate Report
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-md">
                            <DialogHeader>
                                <DialogTitle>
                                    Generate Governance Report
                                </DialogTitle>
                            </DialogHeader>
                            <form
                                onSubmit={handleSubmit}
                                className="space-y-4 pt-2"
                            >
                                <div className="space-y-1.5">
                                    <Label htmlFor="report_scope">Scope</Label>
                                    <Select
                                        value={data.report_scope}
                                        onValueChange={(v) =>
                                            setData(
                                                'report_scope',
                                                v as 'property' | 'agency',
                                            )
                                        }
                                    >
                                        <SelectTrigger id="report_scope">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="property">
                                                Property
                                            </SelectItem>
                                            <SelectItem value="agency">
                                                Agency-wide
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                    {errors.report_scope && (
                                        <p className="text-xs text-destructive">
                                            {errors.report_scope}
                                        </p>
                                    )}
                                </div>

                                {data.report_scope === 'property' && (
                                    <div className="space-y-1.5">
                                        <Label htmlFor="property_id">
                                            Property
                                        </Label>
                                        <Select
                                            value={data.property_id}
                                            onValueChange={(v) =>
                                                setData('property_id', v)
                                            }
                                        >
                                            <SelectTrigger id="property_id">
                                                <SelectValue placeholder="Select a property…" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {properties.map((p) => (
                                                    <SelectItem
                                                        key={p.id}
                                                        value={String(p.id)}
                                                    >
                                                        {p.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        {errors.property_id && (
                                            <p className="text-xs text-destructive">
                                                {errors.property_id}
                                            </p>
                                        )}
                                    </div>
                                )}

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="period_from">
                                            From
                                        </Label>
                                        <Input
                                            id="period_from"
                                            type="date"
                                            value={data.period_from}
                                            onChange={(e) =>
                                                setData(
                                                    'period_from',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                        {errors.period_from && (
                                            <p className="text-xs text-destructive">
                                                {errors.period_from}
                                            </p>
                                        )}
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="period_to">To</Label>
                                        <Input
                                            id="period_to"
                                            type="date"
                                            value={data.period_to}
                                            onChange={(e) =>
                                                setData(
                                                    'period_to',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                        {errors.period_to && (
                                            <p className="text-xs text-destructive">
                                                {errors.period_to}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <DialogFooter>
                                    <Button
                                        type="submit"
                                        disabled={processing}
                                        className="w-full"
                                    >
                                        {processing ? (
                                            <Spinner className="mr-1.5 h-4 w-4" />
                                        ) : (
                                            <ScrollText className="mr-1.5 h-4 w-4" />
                                        )}
                                        Generate Report
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                </div>

                <div className="flex flex-wrap items-end gap-3">
                    <div className="space-y-1">
                        <Label htmlFor="governance-search">
                            Search reports
                        </Label>
                        <Input
                            id="governance-search"
                            ref={searchRef}
                            type="search"
                            className="w-56 max-w-full"
                            placeholder="Search reports…"
                            value={reportSearch}
                            onChange={(event) =>
                                setReportSearch(event.target.value)
                            }
                        />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="governance-property">Property</Label>
                        <Select
                            value={propertyFilter}
                            onValueChange={setPropertyFilter}
                        >
                            <SelectTrigger
                                id="governance-property"
                                aria-label="Filter reports by property"
                                className="w-48 max-w-full"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    All properties
                                </SelectItem>
                                {properties.map((property) => (
                                    <SelectItem
                                        key={property.id}
                                        value={String(property.id)}
                                    >
                                        {property.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="governance-scope">Scope</Label>
                        <Select
                            value={scopeFilter}
                            onValueChange={setScopeFilter}
                        >
                            <SelectTrigger
                                id="governance-scope"
                                aria-label="Filter reports by scope"
                                className="w-40 max-w-full"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All scopes</SelectItem>
                                <SelectItem value="agency">
                                    Agency-wide
                                </SelectItem>
                                <SelectItem value="property">
                                    Property
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="governance-status">Status</Label>
                        <Select
                            value={statusFilter}
                            onValueChange={setStatusFilter}
                        >
                            <SelectTrigger
                                id="governance-status"
                                aria-label="Filter reports by status"
                                className="w-40 max-w-full"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    All statuses
                                </SelectItem>
                                <SelectItem value="pending">Pending</SelectItem>
                                <SelectItem value="processing">
                                    Processing
                                </SelectItem>
                                <SelectItem value="completed">
                                    Completed
                                </SelectItem>
                                <SelectItem value="failed">Failed</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    {hasFilters && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                                setReportSearch('');
                                setPropertyFilter('all');
                                setScopeFilter('all');
                                setStatusFilter('all');
                                searchRef.current?.focus();
                            }}
                        >
                            Clear filters
                        </Button>
                    )}
                </div>
                <p role="status" className="text-sm text-muted-foreground">
                    {filterAnnouncement}
                </p>

                {/* Agency reports */}

                <section>
                    <h2 className="mb-4 text-sm">Agency-Wide Reports</h2>
                    {renderReportTable(
                        agencyReports,
                        'Agency-wide governance reports',
                    )}
                </section>

                {/* Property reports */}
                <section>
                    <h2 className="mb-4 text-sm">Property Reports</h2>
                    {renderReportTable(
                        propertyReports,
                        'Property governance reports',
                    )}
                </section>
            </div>
        </AppLayout>
    );
}
