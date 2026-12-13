import { Head, Link } from '@inertiajs/react';
import { ExternalLink } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import * as PropertyController from '@/actions/App/Http/Controllers/PropertyController';
import {
    PriorityRiskMap,
    type PriorityItem,
} from '@/components/charts/PriorityRiskMap';
import {
    RiskPriorityPanel,
    type RiskPrioritySummary,
} from '@/components/RiskPriorityPanel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import AppLayout from '@/layouts/app-layout';
import type { BreadcrumbItem } from '@/types';

type AdvisorySummary = {
    id: number;
    status: 'pending' | 'processing' | 'completed' | 'failed';
    total_recommendations: number | null;
    issues_analyzed: number | null;
    generated_at: string | null;
    error_message: string | null;
};

type PropertyRow = {
    id: number;
    name: string;
    base_url: string;
    latestAdvisory: AdvisorySummary | null;
};

type PageProps = {
    properties: PropertyRow[];
    selectedPropertyId?: number | null;
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Risk Advisory', href: '/risk-advisory' },
];

function statusVariant(
    status: AdvisorySummary['status'],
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

function formatGeneratedDate(date: string): string {
    return new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
    }).format(new Date(date));
}

export default function Index({ properties, selectedPropertyId }: PageProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedId, setSelectedId] = useState<number | null>(
        selectedPropertyId ?? properties[0]?.id ?? null,
    );
    const [advisoryOverrides, setAdvisoryOverrides] = useState<
        Record<number, AdvisorySummary>
    >({});
    const [livePriorities, setLivePriorities] = useState<PriorityItem[]>([]);
    const [searchAnnouncement, setSearchAnnouncement] = useState('');
    const [selectionAnnouncement, setSelectionAnnouncement] = useState('');

    const filteredProperties = useMemo(() => {
        const query = searchTerm.trim().toLocaleLowerCase();

        if (!query) {
            return properties;
        }

        return properties.filter(
            (property) =>
                property.name.toLocaleLowerCase().includes(query) ||
                property.base_url.toLocaleLowerCase().includes(query),
        );
    }, [properties, searchTerm]);

    const selectedProperty =
        filteredProperties.find((property) => property.id === selectedId) ??
        filteredProperties[0] ??
        null;
    const selectedAdvisory = selectedProperty
        ? (advisoryOverrides[selectedProperty.id] ??
          selectedProperty.latestAdvisory)
        : null;

    useEffect(() => {
        if (searchTerm.trim()) {
            const timeout = window.setTimeout(() => {
                const resultCount = filteredProperties.length;
                const resultLabel =
                    resultCount === 1 ? 'property' : 'properties';
                const selectedMessage = selectedProperty
                    ? ` Showing ${selectedProperty.name}.`
                    : '';

                setSearchAnnouncement(
                    `${resultCount} ${resultLabel} found.${selectedMessage}`,
                );
            }, 500);

            return () => window.clearTimeout(timeout);
        }
    }, [filteredProperties.length, searchTerm, selectedProperty]);

    const handleReportChange = useCallback(
        (propertyId: number, report: RiskPrioritySummary) => {
            if (!report.status) {
                return;
            }

            const status = report.status;

            setAdvisoryOverrides((previous) => ({
                ...previous,
                [propertyId]: {
                    id: report.id ?? previous[propertyId]?.id ?? 0,
                    status,
                    total_recommendations: report.total_recommendations,
                    issues_analyzed: report.issues_analyzed,
                    generated_at: report.generated_at,
                    error_message: null,
                },
            }));
        },
        [],
    );

    function handleSelectProperty(property: PropertyRow) {
        setSelectedId(property.id);
        setLivePriorities([]);
        setSelectionAnnouncement(`Selected ${property.name}.`);
    }

    function handleSearchChange(value: string) {
        setSearchTerm(value);
        setSearchAnnouncement('');

        if (!value) {
            const restoredProperty =
                properties.find((property) => property.id === selectedId) ??
                null;
            setSelectionAnnouncement(
                restoredProperty
                    ? `Showing ${restoredProperty.name}.`
                    : 'No property selected.',
            );
        }
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Risk Advisory" />

            <div className="flex flex-col gap-6 p-6">
                <header>
                    <h1 className="mb-2 text-2xl font-bold text-pretty">
                        Risk Advisory
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Find the highest-impact accessibility fixes for each
                        property.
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

                        {searchTerm && filteredProperties.length > 0 && (
                            <div className="mb-3 flex items-center justify-between gap-2">
                                <span className="text-xs text-muted-foreground">
                                    {filteredProperties.length} of{' '}
                                    {properties.length} properties
                                </span>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleSearchChange('')}
                                >
                                    Clear search
                                </Button>
                            </div>
                        )}

                        <p role="status" aria-live="polite" className="sr-only">
                            {searchTerm ? searchAnnouncement : ''}
                        </p>
                        <p role="status" aria-live="polite" className="sr-only">
                            {selectionAnnouncement}
                        </p>

                        {properties.length === 0 ? (
                            <p className="py-6 text-sm text-muted-foreground">
                                No properties found.
                            </p>
                        ) : filteredProperties.length === 0 ? (
                            <div className="py-4">
                                <p className="text-sm text-muted-foreground">
                                    No properties match your search.
                                </p>
                            </div>
                        ) : (
                            <ul className="space-y-2">
                                {filteredProperties.map((property) => {
                                    const advisory =
                                        advisoryOverrides[property.id] ??
                                        property.latestAdvisory;
                                    const isSelected =
                                        selectedProperty?.id === property.id;

                                    return (
                                        <li key={property.id}>
                                            <button
                                                type="button"
                                                aria-pressed={isSelected}
                                                onClick={() =>
                                                    handleSelectProperty(
                                                        property,
                                                    )
                                                }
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
                                                    {advisory ? (
                                                        <Badge
                                                            variant={statusVariant(
                                                                advisory.status,
                                                            )}
                                                            className="capitalize"
                                                        >
                                                            {advisory.status}
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant="outline">
                                                            Not generated
                                                        </Badge>
                                                    )}
                                                    <span className="text-xs text-muted-foreground tabular-nums">
                                                        {advisory?.total_recommendations ??
                                                            0}{' '}
                                                        recommendations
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
                                            {selectedAdvisory ? (
                                                <Badge
                                                    variant={statusVariant(
                                                        selectedAdvisory.status,
                                                    )}
                                                    className="capitalize"
                                                >
                                                    {selectedAdvisory.status}
                                                </Badge>
                                            ) : (
                                                <Badge variant="outline">
                                                    Not generated
                                                </Badge>
                                            )}
                                        </div>
                                        <p className="text-sm break-all text-muted-foreground">
                                            {selectedProperty.base_url}
                                        </p>
                                        {selectedAdvisory?.generated_at && (
                                            <p className="mt-1 text-xs text-muted-foreground">
                                                Updated{' '}
                                                {formatGeneratedDate(
                                                    selectedAdvisory.generated_at,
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
                                        {selectedAdvisory?.id ? (
                                            <Link
                                                href={`/risk-advisory/${selectedAdvisory.id}`}
                                                className="inline-flex min-h-11 items-center gap-2 rounded border px-3 text-sm font-medium underline-offset-4 hover:bg-muted hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                            >
                                                Full advisory report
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
                                            Recommendations
                                        </dt>
                                        <dd className="mt-1 text-lg font-semibold tabular-nums">
                                            {selectedAdvisory?.total_recommendations ??
                                                '—'}
                                        </dd>
                                    </div>
                                    <div className="rounded border p-3">
                                        <dt className="text-xs text-muted-foreground">
                                            Issues analysed
                                        </dt>
                                        <dd className="mt-1 text-lg font-semibold tabular-nums">
                                            {selectedAdvisory?.issues_analyzed ??
                                                '—'}
                                        </dd>
                                    </div>
                                </dl>

                                <Tabs
                                    defaultValue="priorities"
                                    activationMode="manual"
                                    className="min-w-0"
                                >
                                    <TabsList
                                        aria-label="Advisory views"
                                        className="grid h-auto w-full grid-cols-2"
                                    >
                                        <TabsTrigger
                                            value="priorities"
                                            className="min-h-11 whitespace-normal"
                                        >
                                            Risk priorities
                                        </TabsTrigger>
                                        <TabsTrigger
                                            value="risk-map"
                                            className="min-h-11 whitespace-normal"
                                        >
                                            Page risk map
                                        </TabsTrigger>
                                    </TabsList>
                                    <TabsContent
                                        value="priorities"
                                        className="pt-4"
                                    >
                                        <RiskPriorityPanel
                                            key={selectedProperty.id}
                                            propertyId={selectedProperty.id}
                                            onPrioritiesChange={
                                                setLivePriorities
                                            }
                                            onReportChange={handleReportChange}
                                        />
                                    </TabsContent>
                                    <TabsContent
                                        value="risk-map"
                                        className="pt-4"
                                    >
                                        <h3 className="mb-3 text-base font-semibold">
                                            Priority risk by page
                                        </h3>
                                        <PriorityRiskMap
                                            key={selectedProperty.id}
                                            siteId={selectedProperty.id}
                                            priorityItems={livePriorities}
                                        />
                                    </TabsContent>
                                </Tabs>
                            </>
                        ) : (
                            <div className="flex min-h-64 flex-col items-center justify-center rounded border p-6 text-center">
                                <h2
                                    id="selected-property-heading"
                                    className="text-lg font-semibold"
                                >
                                    {properties.length === 0
                                        ? 'Add a property to get started'
                                        : 'Select a property to view its advisory'}
                                </h2>
                                <p className="mt-2 max-w-md text-sm text-muted-foreground">
                                    {properties.length === 0
                                        ? 'Create a property to generate ranked accessibility risk priorities.'
                                        : 'Try a different name or website address, or clear the current search.'}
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
                                        onClick={() => handleSearchChange('')}
                                    >
                                        Clear property search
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
