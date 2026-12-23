import { Head, Link, router } from '@inertiajs/react';
import { AuditFindingsTrendChart } from '@/components/charts/AuditFindingsTrendChart';
import { Button } from '@/components/ui/button';
import AppLayout from '@/layouts/app-layout';
import type { BreadcrumbItem } from '@/types';

type Property = { id: number; name: string };

type AuditCard = {
    id: number;
    title: string;
    status: string;
    generated_at: string | null;
    property: Property | null;
};

type PaginatedAudits = {
    data: AuditCard[];
    current_page: number;
    last_page: number;
    next_page_url: string | null;
    prev_page_url: string | null;
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Audits', href: '/audits' },
    { title: 'Audit Dashboard', href: '/audits/dashboard' },
];

export default function AuditsDashboard({
    audits,
    properties,
    selectedPropertyId,
}: {
    audits: PaginatedAudits;
    properties: Property[];
    selectedPropertyId: number | null;
}) {
    const trendProperty =
        selectedPropertyId !== null
            ? properties.find((property) => property.id === selectedPropertyId)
            : (audits.data.find((audit) => audit.property !== null)?.property ??
              properties[0]);

    function filterByProperty(propertyId: string) {
        router.get(
            '/audits/dashboard',
            propertyId ? { property_id: propertyId } : {},
            { preserveState: true, replace: true },
        );
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Audit Dashboard" />

            <div className="flex flex-col gap-6 p-6">
                <div className="flex items-center justify-between gap-4">
                    <div>
                        <h1 className="mb-4 text-2xl font-bold">
                            Audit Dashboard
                        </h1>
                        <p className="text-sm">
                            Completed scan finding counts and audit history.
                        </p>
                    </div>
                    <Link href="/audits">
                        <Button variant="outline" size="sm">
                            All Audits
                        </Button>
                    </Link>
                </div>

                {/* Property filter */}
                {properties.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            aria-pressed={selectedPropertyId === null}
                            onClick={() => filterByProperty('')}
                            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${selectedPropertyId === null ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
                        >
                            All properties
                        </button>
                        {properties.map((p) => (
                            <button
                                key={p.id}
                                type="button"
                                aria-pressed={selectedPropertyId === p.id}
                                onClick={() => filterByProperty(String(p.id))}
                                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${selectedPropertyId === p.id ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
                            >
                                {p.name}
                            </button>
                        ))}
                    </div>
                )}

                {trendProperty && (
                    <section
                        aria-labelledby="audit-finding-trend-heading"
                        className="min-w-0 rounded border bg-card p-4 sm:p-6"
                    >
                        <h2
                            id="audit-finding-trend-heading"
                            className="mb-3 text-lg font-semibold"
                        >
                            Scan Finding Count History - {trendProperty.name}
                        </h2>
                        {selectedPropertyId === null && (
                            <p className="mb-3 text-sm text-muted-foreground">
                                Showing scan history for {trendProperty.name}.
                                Select a property above to change the chart.
                            </p>
                        )}
                        <AuditFindingsTrendChart
                            key={trendProperty.id}
                            propertyId={trendProperty.id}
                        />
                    </section>
                )}

                {/* Audit cards */}
                {audits.data.length === 0 ? (
                    <div className="flex flex-col items-center gap-3 rounded border py-16 text-center">
                        <p className="text-muted-foreground">
                            No completed audits found.
                        </p>
                        <Link href="/audits">
                            <Button size="sm">Run an audit</Button>
                        </Link>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {audits.data.map((audit) => (
                            <Link
                                key={audit.id}
                                href={`/audits/${audit.id}`}
                                className="block rounded border bg-card p-5 transition-colors hover:bg-muted/30"
                            >
                                <div className="mb-3 flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="line-clamp-2 leading-tight font-medium">
                                            {audit.title}
                                        </p>
                                        {audit.property && (
                                            <p className="mt-0.5 text-xs text-muted-foreground">
                                                {audit.property.name}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="flex items-center justify-between text-xs text-muted-foreground">
                                    {audit.generated_at && (
                                        <span>
                                            {new Date(
                                                audit.generated_at,
                                            ).toLocaleDateString()}
                                        </span>
                                    )}
                                </div>
                            </Link>
                        ))}
                    </div>
                )}

                {/* Pagination */}
                {audits.last_page > 1 && (
                    <div className="flex justify-center gap-2">
                        {audits.prev_page_url && (
                            <Link href={audits.prev_page_url}>
                                <Button variant="outline" size="sm">
                                    Previous
                                </Button>
                            </Link>
                        )}
                        <span className="flex items-center px-3 text-sm text-muted-foreground">
                            Page {audits.current_page} of {audits.last_page}
                        </span>
                        {audits.next_page_url && (
                            <Link href={audits.next_page_url}>
                                <Button variant="outline" size="sm">
                                    Next
                                </Button>
                            </Link>
                        )}
                    </div>
                )}
            </div>
        </AppLayout>
    );
}
