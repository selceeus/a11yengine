import { Head, Link, router } from '@inertiajs/react';
import { Layers } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import GenerateIssueClustersController from '@/actions/App/Http/Controllers/Api/GenerateIssueClustersController';
import * as IssueClusterController from '@/actions/App/Http/Controllers/IssueClusterController';
import * as PropertyController from '@/actions/App/Http/Controllers/PropertyController';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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

type ClusterSummary = {
    id: number;
    status: 'pending' | 'processing' | 'completed' | 'failed';
    total_clusters: number | null;
    open_issues_analyzed: number | null;
    generated_at: string | null;
    error_message: string | null;
};

type PropertyRow = {
    id: number;
    name: string;
    base_url: string;
    latestCluster: ClusterSummary | null;
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Issue Clusters', href: '/issue-clusters' },
];

function statusVariant(
    status: ClusterSummary['status'],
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

function getCsrfToken(): string {
    return (
        (
            document.head.querySelector(
                'meta[name="csrf-token"]',
            ) as HTMLMetaElement | null
        )?.content ?? ''
    );
}

export default function Index({ properties }: { properties: PropertyRow[] }) {
    const [generating, setGenerating] = useState<Record<number, boolean>>({});
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState('all');
    const [announcement, setAnnouncement] = useState('');
    const searchRef = useRef<HTMLInputElement>(null);
    const firstFilterRender = useRef(true);
    const filteredProperties = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();

        return properties.filter(
            (property) =>
                (status === 'all' ||
                    (property.latestCluster?.status ?? 'not-generated') ===
                        status) &&
                (!query ||
                    property.name.toLocaleLowerCase().includes(query) ||
                    property.base_url.toLocaleLowerCase().includes(query)),
        );
    }, [properties, search, status]);
    const hasFilters = Boolean(search) || status !== 'all';

    useEffect(() => {
        if (firstFilterRender.current) {
            firstFilterRender.current = false;
            return;
        }

        const timeout = window.setTimeout(() => {
            const details = [
                search.trim() && `search: ${search.trim()}`,
                status !== 'all' &&
                    `status: ${status === 'not-generated' ? 'not generated' : status}`,
            ]
                .filter(Boolean)
                .join(', ');
            setAnnouncement(
                `${filteredProperties.length} ${filteredProperties.length === 1 ? 'property' : 'properties'} found. ${details ? `Filters: ${details}.` : 'All filters cleared.'}`,
            );
        }, 500);

        return () => window.clearTimeout(timeout);
    }, [filteredProperties.length, search, status]);

    async function handleGenerate(property: PropertyRow) {
        setGenerating((prev) => ({ ...prev, [property.id]: true }));

        try {
            await fetch(GenerateIssueClustersController(property.id).url, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': getCsrfToken(),
                },
            });

            // Navigate to property show page where the IssueClusterPanel will poll for progress
            router.visit(
                PropertyController.show(property.id).url + '#clusters',
            );
        } catch {
            setGenerating((prev) => ({ ...prev, [property.id]: false }));
        }
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Issue Clusters" />

            <div className="flex flex-col gap-6 p-6">
                <div>
                    <h1 className="mb-4 text-2xl font-bold">Issue Clusters</h1>
                    <p className="text-sm">
                        Grouped accessibility issues by root cause and
                        component, per property.
                    </p>
                </div>

                <div className="flex flex-wrap items-end gap-3">
                    <div className="space-y-1">
                        <label
                            htmlFor="clusters-property-search"
                            className="block text-sm"
                        >
                            Search properties
                        </label>
                        <Input
                            id="clusters-property-search"
                            ref={searchRef}
                            type="search"
                            aria-label="Search properties"
                            placeholder="Search properties…"
                            className="w-56 max-w-full"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />
                    </div>
                    <div className="space-y-1">
                        <label
                            htmlFor="clusters-property-status"
                            className="block text-sm"
                        >
                            Cluster status
                        </label>
                        <Select value={status} onValueChange={setStatus}>
                            <SelectTrigger
                                id="clusters-property-status"
                                aria-label="Filter by cluster status"
                                className="w-44 max-w-full"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    All statuses
                                </SelectItem>
                                <SelectItem value="not-generated">
                                    Not generated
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
                                setSearch('');
                                setStatus('all');
                                searchRef.current?.focus();
                            }}
                        >
                            Clear filters
                        </Button>
                    )}
                </div>
                <p role="status" className="text-sm text-muted-foreground">
                    {announcement}
                </p>
                <div
                    role="region"
                    aria-label="Issue clusters by property"
                    tabIndex={0}
                    className="overflow-x-auto rounded border"
                >
                    <table className="data-table w-full text-sm">
                        <caption className="sr-only">
                            Issue clusters by property
                        </caption>
                        <thead className="border-b bg-muted/50">
                            <tr className="text-xs text-muted-foreground">
                                <th className="px-4 py-3 text-left font-medium">
                                    Property
                                </th>
                                <th className="px-4 py-3 text-left font-medium">
                                    Status
                                </th>
                                <th className="px-4 py-3 text-right font-medium">
                                    Clusters
                                </th>
                                <th className="px-4 py-3 text-right font-medium">
                                    Issues Analysed
                                </th>
                                <th className="px-4 py-3 text-left font-medium">
                                    Generated
                                </th>
                                <th className="px-4 py-3"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {properties.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={6}
                                        className="px-4 py-10 text-center text-sm text-muted-foreground"
                                    >
                                        No properties found.
                                    </td>
                                </tr>
                            ) : filteredProperties.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={6}
                                        className="px-4 py-10 text-center text-sm text-muted-foreground"
                                    >
                                        No properties match your filters.
                                    </td>
                                </tr>
                            ) : (
                                filteredProperties.map((property) => {
                                    const cluster = property.latestCluster;
                                    const isInProgress =
                                        cluster?.status === 'pending' ||
                                        cluster?.status === 'processing';

                                    return (
                                        <tr
                                            key={property.id}
                                            className="transition-colors hover:bg-muted/30"
                                        >
                                            <td className="px-4 py-3">
                                                <Link
                                                    href={
                                                        PropertyController.show(
                                                            property.id,
                                                        ).url
                                                    }
                                                    className="font-medium hover:underline"
                                                >
                                                    {property.name}
                                                </Link>
                                                <p className="truncate text-xs text-muted-foreground">
                                                    {property.base_url}
                                                </p>
                                            </td>

                                            <td className="px-4 py-3">
                                                {cluster ? (
                                                    <Badge
                                                        variant={statusVariant(
                                                            cluster.status,
                                                        )}
                                                        className="capitalize"
                                                    >
                                                        {cluster.status}
                                                    </Badge>
                                                ) : (
                                                    <span className="text-muted-foreground">
                                                        —
                                                    </span>
                                                )}
                                            </td>

                                            <td className="px-4 py-3 text-right text-muted-foreground tabular-nums">
                                                {cluster?.total_clusters ?? '—'}
                                            </td>

                                            <td className="px-4 py-3 text-right text-muted-foreground tabular-nums">
                                                {cluster?.open_issues_analyzed ??
                                                    '—'}
                                            </td>

                                            <td className="px-4 py-3 text-muted-foreground">
                                                {cluster?.generated_at
                                                    ? new Date(
                                                          cluster.generated_at,
                                                      ).toLocaleDateString()
                                                    : '—'}
                                            </td>

                                            <td className="px-4 py-3">
                                                <div className="flex items-center justify-end gap-3">
                                                    {cluster?.status ===
                                                    'completed' ? (
                                                        <Link
                                                            href={
                                                                IssueClusterController.show(
                                                                    cluster.id,
                                                                ).url
                                                            }
                                                            className="text-sm text-primary hover:underline"
                                                        >
                                                            Details
                                                        </Link>
                                                    ) : cluster ? (
                                                        <Link
                                                            href={
                                                                PropertyController.show(
                                                                    property.id,
                                                                ).url +
                                                                '#clusters'
                                                            }
                                                            className="text-sm text-primary hover:underline"
                                                        >
                                                            View
                                                        </Link>
                                                    ) : null}

                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={
                                                            generating[
                                                                property.id
                                                            ] ?? isInProgress
                                                        }
                                                        onClick={() =>
                                                            handleGenerate(
                                                                property,
                                                            )
                                                        }
                                                    >
                                                        {generating[
                                                            property.id
                                                        ] || isInProgress ? (
                                                            <Spinner className="mr-1.5 h-3.5 w-3.5" />
                                                        ) : (
                                                            <Layers className="mr-1.5 h-3.5 w-3.5" />
                                                        )}
                                                        {cluster
                                                            ? 'Regenerate'
                                                            : 'Generate'}
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </AppLayout>
    );
}
