import { Head, Link } from '@inertiajs/react';
import { ExternalLink } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as PropertyController from '@/actions/App/Http/Controllers/PropertyController';
import {
    ContentAuditPanel,
    type ContentAuditSummary,
} from '@/components/ContentAuditPanel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import AppLayout from '@/layouts/app-layout';
import type { BreadcrumbItem } from '@/types';

type AuditSummary = {
    id: number | null;
    status: ContentAuditSummary['status'];
    total_issues: number | null;
    pages_analyzed: number | null;
    generated_at: string | null;
};

type PropertyRow = {
    id: number;
    name: string;
    base_url: string;
    latestAudit: AuditSummary | null;
};

type PageProps = {
    properties: PropertyRow[];
};

type PropertyStatusFilter =
    | 'all'
    | 'pending'
    | 'processing'
    | 'completed'
    | 'failed'
    | 'not-generated';

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Content Audit', href: '/content-audit' },
];

function statusVariant(
    status: AuditSummary['status'],
): 'default' | 'secondary' | 'destructive' | 'outline' {
    switch (status) {
        case 'completed':
            return 'default';
        case 'processing':
        case 'pending':
            return 'secondary';
        case 'failed':
            return 'destructive';
        default:
            return 'outline';
    }
}

function restoredResultsAnnouncement(
    prefix: string,
    properties: PropertyRow[],
    selectedId: number | null,
): string {
    const restoredProperty =
        properties.find((property) => property.id === selectedId) ??
        properties[0] ??
        null;
    const count = properties.length;

    return `${prefix} ${count} ${count === 1 ? 'property' : 'properties'} found.${
        restoredProperty ? ` Showing ${restoredProperty.name}.` : ''
    }`;
}

export default function Index({ properties }: PageProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] =
        useState<PropertyStatusFilter>('all');
    const [selectedId, setSelectedId] = useState<number | null>(
        properties[0]?.id ?? null,
    );
    const [auditOverrides, setAuditOverrides] = useState<
        Record<number, AuditSummary>
    >({});
    const [searchAnnouncement, setSearchAnnouncement] = useState('');
    const [selectionAnnouncement, setSelectionAnnouncement] = useState('');
    const searchRef = useRef<HTMLInputElement>(null);

    const filteredProperties = useMemo(() => {
        const query = searchTerm.trim().toLocaleLowerCase();

        return properties.filter((property) => {
            const matchesSearch =
                !query ||
                property.name.toLocaleLowerCase().includes(query) ||
                property.base_url.toLocaleLowerCase().includes(query);
            const audit = auditOverrides[property.id] ?? property.latestAudit;
            const propertyStatus = audit?.status ?? 'not-generated';
            const matchesStatus =
                statusFilter === 'all' || propertyStatus === statusFilter;

            return matchesSearch && matchesStatus;
        });
    }, [auditOverrides, properties, searchTerm, statusFilter]);

    const selectedProperty =
        filteredProperties.find((property) => property.id === selectedId) ??
        filteredProperties[0] ??
        null;
    const selectedAudit = selectedProperty
        ? (auditOverrides[selectedProperty.id] ?? selectedProperty.latestAudit)
        : null;

    useEffect(() => {
        if (searchTerm.trim() || statusFilter !== 'all') {
            const timeout = window.setTimeout(() => {
                const count = filteredProperties.length;
                const searchFilter = searchTerm.trim()
                    ? `search “${searchTerm.trim()}”`
                    : null;
                const statusLabel =
                    statusFilter === 'not-generated'
                        ? 'Not generated'
                        : statusFilter.charAt(0).toUpperCase() +
                          statusFilter.slice(1);
                const statusFilterLabel =
                    statusFilter === 'all'
                        ? null
                        : `audit status ${statusLabel}`;
                const activeFilters = [searchFilter, statusFilterLabel].filter(
                    Boolean,
                );
                setSearchAnnouncement(
                    `${count} ${count === 1 ? 'property' : 'properties'} found${
                        activeFilters.length
                            ? ` for ${activeFilters.join(' and ')}`
                            : ''
                    }.${
                        selectedProperty
                            ? ` Showing ${selectedProperty.name}.`
                            : ''
                    }`,
                );
            }, 500);

            return () => window.clearTimeout(timeout);
        }
    }, [filteredProperties.length, searchTerm, selectedProperty, statusFilter]);

    const handleReportChange = useCallback(
        (propertyId: number, report: ContentAuditSummary) => {
            setAuditOverrides((previous) => ({
                ...previous,
                [propertyId]: report,
            }));
        },
        [],
    );

    function handleSearchChange(value: string) {
        setSearchTerm(value);
        if (!value.trim() && searchTerm.trim() && statusFilter === 'all') {
            setSearchAnnouncement(
                restoredResultsAnnouncement(
                    'Search cleared.',
                    properties,
                    selectedId,
                ),
            );
        } else {
            setSearchAnnouncement('');
        }
        setSelectionAnnouncement('');
    }

    function clearFilters() {
        handleSearchChange('');
        setStatusFilter('all');
        setSelectionAnnouncement('');
        setSearchAnnouncement(
            restoredResultsAnnouncement(
                'Filters cleared.',
                properties,
                selectedId,
            ),
        );
        searchRef.current?.focus();
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Content Audit" />

            <div className="flex min-w-0 flex-col gap-6 p-4 sm:p-6">
                <header>
                    <h1 className="mb-2 text-2xl font-bold text-pretty">
                        Content Audit
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Review vague links, missing alt text, unlabelled forms,
                        heading structure, and readability for each property.
                    </p>
                </header>

                <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
                    <aside
                        aria-labelledby="property-list-heading"
                        className="min-w-0 rounded border bg-card p-4"
                    >
                        <div className="mb-4 flex items-baseline justify-between gap-2">
                            <h2
                                id="property-list-heading"
                                className="text-base font-semibold"
                            >
                                Properties
                            </h2>
                            <span className="text-xs text-muted-foreground tabular-nums">
                                {properties.length}
                            </span>
                        </div>

                        <div className="mb-4 space-y-1.5">
                            <label
                                htmlFor="property-search"
                                className="text-sm font-medium"
                            >
                                Find a property
                            </label>
                            <Input
                                ref={searchRef}
                                id="property-search"
                                type="search"
                                value={searchTerm}
                                aria-describedby="property-search-help"
                                onChange={(event) =>
                                    handleSearchChange(event.target.value)
                                }
                            />
                            <p
                                id="property-search-help"
                                className="text-xs text-muted-foreground"
                            >
                                Search by name or website address.
                            </p>
                        </div>

                        <div className="mb-4 space-y-1.5">
                            <label
                                htmlFor="property-status-filter"
                                className="text-sm font-medium"
                            >
                                Filter by audit status
                            </label>
                            <select
                                id="property-status-filter"
                                value={statusFilter}
                                onChange={(event) => {
                                    const nextStatus = event.target
                                        .value as PropertyStatusFilter;
                                    setStatusFilter(nextStatus);
                                    setSearchAnnouncement(
                                        nextStatus === 'all' &&
                                            !searchTerm.trim()
                                            ? restoredResultsAnnouncement(
                                                  'Audit status filter cleared.',
                                                  properties,
                                                  selectedId,
                                              )
                                            : '',
                                    );
                                    setSelectionAnnouncement('');
                                }}
                                className="min-h-11 w-full min-w-0 rounded border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                            >
                                <option value="all">All statuses</option>
                                <option value="pending">Pending</option>
                                <option value="processing">Processing</option>
                                <option value="completed">Completed</option>
                                <option value="failed">Failed</option>
                                <option value="not-generated">
                                    Not generated
                                </option>
                            </select>
                        </div>

                        {(searchTerm.trim() || statusFilter !== 'all') && (
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs text-muted-foreground">
                                    {filteredProperties.length} of{' '}
                                    {properties.length} properties
                                </span>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="min-h-11"
                                    onClick={clearFilters}
                                >
                                    Clear filters
                                </Button>
                            </div>
                        )}

                        <p role="status" className="sr-only">
                            {searchAnnouncement}
                        </p>
                        <p role="status" className="sr-only">
                            {selectionAnnouncement}
                        </p>

                        {properties.length === 0 ? (
                            <p className="py-6 text-sm text-muted-foreground">
                                No properties found.
                            </p>
                        ) : filteredProperties.length === 0 ? (
                            <p className="py-4 text-sm text-muted-foreground">
                                No properties match the current filters. Adjust
                                your search or status filter, or clear all
                                filters.
                            </p>
                        ) : (
                            <ul className="space-y-2">
                                {filteredProperties.map((property) => {
                                    const audit =
                                        auditOverrides[property.id] ??
                                        property.latestAudit;
                                    const isSelected =
                                        selectedProperty?.id === property.id;

                                    return (
                                        <li key={property.id}>
                                            <button
                                                type="button"
                                                aria-pressed={isSelected}
                                                onClick={() => {
                                                    setSelectedId(property.id);
                                                    setSelectionAnnouncement(
                                                        `Selected ${property.name}.`,
                                                    );
                                                }}
                                                className={`flex min-h-11 w-full min-w-0 flex-col gap-2 rounded border p-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                                                    isSelected
                                                        ? 'border-primary bg-primary/5 ring-1 ring-primary'
                                                        : 'border-transparent'
                                                }`}
                                            >
                                                <span className="w-full min-w-0">
                                                    <span className="block text-sm font-medium break-words">
                                                        {property.name}
                                                    </span>
                                                    <span className="mt-1 block text-xs break-all text-muted-foreground">
                                                        {property.base_url}
                                                    </span>
                                                </span>
                                                <span className="flex w-full flex-wrap items-center justify-between gap-2">
                                                    <Badge
                                                        variant={statusVariant(
                                                            audit?.status ??
                                                                null,
                                                        )}
                                                        className="capitalize"
                                                    >
                                                        {audit?.status ??
                                                            'Not generated'}
                                                    </Badge>
                                                    <span className="text-xs text-muted-foreground tabular-nums">
                                                        {audit?.total_issues ??
                                                            '—'}{' '}
                                                        issues
                                                    </span>
                                                </span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </aside>

                    <section
                        aria-labelledby="selected-property-heading"
                        className="min-w-0"
                    >
                        {selectedProperty ? (
                            <>
                                <div className="mb-5 flex flex-wrap items-start justify-between gap-4 border-b pb-5">
                                    <div className="min-w-0">
                                        <div className="mb-2 flex flex-wrap items-center gap-3">
                                            <h2
                                                id="selected-property-heading"
                                                className="min-w-0 text-xl font-semibold text-pretty break-words"
                                            >
                                                {selectedProperty.name}
                                            </h2>
                                            <Badge
                                                variant={statusVariant(
                                                    selectedAudit?.status ??
                                                        null,
                                                )}
                                                className="capitalize"
                                            >
                                                {selectedAudit?.status ??
                                                    'Not generated'}
                                            </Badge>
                                        </div>
                                        <p className="text-sm break-all text-muted-foreground">
                                            {selectedProperty.base_url}
                                        </p>
                                        {selectedAudit?.generated_at && (
                                            <p className="mt-1 text-xs text-muted-foreground">
                                                Updated{' '}
                                                {new Intl.DateTimeFormat(
                                                    undefined,
                                                    { dateStyle: 'medium' },
                                                ).format(
                                                    new Date(
                                                        selectedAudit.generated_at,
                                                    ),
                                                )}
                                            </p>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <Link
                                            href={
                                                PropertyController.show(
                                                    selectedProperty.id,
                                                ).url
                                            }
                                            className="inline-flex min-h-11 items-center gap-2 rounded border px-3 text-sm font-medium underline-offset-4 hover:bg-muted hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                        >
                                            Property details
                                            <ExternalLink
                                                aria-hidden="true"
                                                className="h-4 w-4"
                                            />
                                        </Link>
                                        {selectedAudit?.id ? (
                                            <Link
                                                href={`/content-audit/${selectedAudit.id}`}
                                                className="inline-flex min-h-11 items-center gap-2 rounded border px-3 text-sm font-medium underline-offset-4 hover:bg-muted hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                            >
                                                Full audit report
                                                <ExternalLink
                                                    aria-hidden="true"
                                                    className="h-4 w-4"
                                                />
                                            </Link>
                                        ) : null}
                                    </div>
                                </div>

                                <dl className="mb-5 grid gap-3 sm:grid-cols-2">
                                    <div className="rounded border p-3">
                                        <dt className="text-xs text-muted-foreground">
                                            Issues found
                                        </dt>
                                        <dd className="mt-1 text-lg font-semibold tabular-nums">
                                            {selectedAudit?.total_issues ?? '—'}
                                        </dd>
                                    </div>
                                    <div className="rounded border p-3">
                                        <dt className="text-xs text-muted-foreground">
                                            Pages analysed
                                        </dt>
                                        <dd className="mt-1 text-lg font-semibold tabular-nums">
                                            {selectedAudit?.pages_analyzed ??
                                                '—'}
                                        </dd>
                                    </div>
                                </dl>

                                <ContentAuditPanel
                                    key={selectedProperty.id}
                                    propertyId={selectedProperty.id}
                                    onReportChange={handleReportChange}
                                />
                            </>
                        ) : (
                            <div className="flex min-h-64 flex-col items-center justify-center rounded border p-6 text-center">
                                <h2
                                    id="selected-property-heading"
                                    className="text-lg font-semibold"
                                >
                                    {properties.length === 0
                                        ? 'Add a property to get started'
                                        : 'Select a property to view its audit'}
                                </h2>
                                <p className="mt-2 max-w-md text-sm text-muted-foreground">
                                    {properties.length === 0
                                        ? 'Create a property to review its content accessibility.'
                                        : 'Adjust your search or audit status filter, or clear all filters.'}
                                </p>
                                {properties.length === 0 ? (
                                    <Button asChild className="mt-4">
                                        <Link
                                            href={
                                                PropertyController.create().url
                                            }
                                        >
                                            Add property
                                        </Link>
                                    </Button>
                                ) : (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        className="mt-4"
                                        onClick={clearFilters}
                                    >
                                        Clear all filters
                                    </Button>
                                )}
                            </div>
                        )}
                    </section>
                </div>
            </div>
        </AppLayout>
    );
}
