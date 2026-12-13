import { Head, Link, router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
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
import AppLayout from '@/layouts/app-layout';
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
    organization: Organization | null;
};

type Filters = {
    search?: string;
    organization?: string;
    industry?: string;
    risk?: string;
    status?: string;
};

function riskVariant(
    risk: 'high' | 'medium' | 'low' | null,
): 'destructive' | 'default' | 'secondary' | 'outline' {
    switch (risk) {
        case 'high':
            return 'destructive';
        case 'medium':
            return 'default';
        case 'low':
            return 'secondary';
        default:
            return 'outline';
    }
}

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Properties', href: PropertyController.index().url },
];

export default function Index({
    properties,
    filters = {},
    organizations,
    industries,
    statuses,
}: {
    properties: Property[];
    filters?: Filters;
    organizations: Organization[];
    industries: { value: string; label: string }[];
    statuses: string[];
}) {
    const [activeFilters, setActiveFilters] = useState<Filters>(filters);
    const firstRender = useRef(true);
    const searchRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (firstRender.current) {
            firstRender.current = false;
            return;
        }

        const timeout = window.setTimeout(() => {
            const query = Object.fromEntries(
                Object.entries(activeFilters).filter(([, value]) => value),
            );
            router.get(PropertyController.index().url, query, {
                preserveState: true,
                preserveScroll: true,
                replace: true,
            });
        }, 350);

        return () => window.clearTimeout(timeout);
    }, [activeFilters]);

    function updateFilter(key: keyof Filters, value: string) {
        setActiveFilters((current) => ({ ...current, [key]: value }));
    }

    const hasFilters = Object.values(activeFilters).some(Boolean);
    const filterSummary = [
        filters.search && `search: ${filters.search}`,
        filters.organization &&
            `organization: ${organizations.find((organization) => String(organization.id) === filters.organization)?.name ?? filters.organization}`,
        filters.industry &&
            `industry: ${industries.find((industry) => industry.value === filters.industry)?.label ?? filters.industry}`,
        filters.risk && `legal risk: ${filters.risk}`,
        filters.status && `status: ${filters.status}`,
    ]
        .filter(Boolean)
        .join(', ');

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Properties" />

            <div className="flex flex-col gap-6 p-6">
                <div className="flex items-center justify-between">
                    <h1 className="mb-4 text-2xl font-bold">Properties</h1>
                    <Button asChild>
                        <Link href={PropertyController.create().url}>
                            Add property
                        </Link>
                    </Button>
                </div>

                <div className="flex flex-wrap items-end gap-3">
                    <div className="space-y-1">
                        <label
                            htmlFor="properties-search"
                            className="block text-sm"
                        >
                            Search properties
                        </label>
                        <Input
                            id="properties-search"
                            ref={searchRef}
                            type="search"
                            className="w-56 max-w-full"
                            placeholder="Search properties…"
                            value={activeFilters.search ?? ''}
                            onChange={(event) =>
                                updateFilter('search', event.target.value)
                            }
                            aria-label="Search properties"
                        />
                    </div>
                    <div className="space-y-1">
                        <label
                            htmlFor="properties-organization"
                            className="block text-sm"
                        >
                            Organization
                        </label>
                        <Select
                            value={activeFilters.organization || 'all'}
                            onValueChange={(value) =>
                                updateFilter(
                                    'organization',
                                    value === 'all' ? '' : value,
                                )
                            }
                        >
                            <SelectTrigger
                                id="properties-organization"
                                aria-label="Filter by organization"
                                className="w-48 max-w-full"
                            >
                                <SelectValue placeholder="All organizations" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    All organizations
                                </SelectItem>
                                {organizations.map((organization) => (
                                    <SelectItem
                                        key={organization.id}
                                        value={String(organization.id)}
                                    >
                                        {organization.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <label
                            htmlFor="properties-industry"
                            className="block text-sm"
                        >
                            Industry
                        </label>
                        <Select
                            value={activeFilters.industry || 'all'}
                            onValueChange={(value) =>
                                updateFilter(
                                    'industry',
                                    value === 'all' ? '' : value,
                                )
                            }
                        >
                            <SelectTrigger
                                id="properties-industry"
                                aria-label="Filter by industry"
                                className="w-44 max-w-full"
                            >
                                <SelectValue placeholder="All industries" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    All industries
                                </SelectItem>
                                <SelectItem value="none">
                                    No industry
                                </SelectItem>
                                {industries.map((industry) => (
                                    <SelectItem
                                        key={industry.value}
                                        value={industry.value}
                                    >
                                        {industry.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <label
                            htmlFor="properties-risk"
                            className="block text-sm"
                        >
                            Legal risk
                        </label>
                        <Select
                            value={activeFilters.risk || 'all'}
                            onValueChange={(value) =>
                                updateFilter(
                                    'risk',
                                    value === 'all' ? '' : value,
                                )
                            }
                        >
                            <SelectTrigger
                                id="properties-risk"
                                aria-label="Filter by legal risk"
                                className="w-40 max-w-full"
                            >
                                <SelectValue placeholder="All legal risks" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    All legal risks
                                </SelectItem>
                                <SelectItem value="high">High</SelectItem>
                                <SelectItem value="medium">Medium</SelectItem>
                                <SelectItem value="low">Low</SelectItem>
                                <SelectItem value="none">
                                    No risk level
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="space-y-1">
                        <label
                            htmlFor="properties-status"
                            className="block text-sm"
                        >
                            Status
                        </label>
                        <Select
                            value={activeFilters.status || 'all'}
                            onValueChange={(value) =>
                                updateFilter(
                                    'status',
                                    value === 'all' ? '' : value,
                                )
                            }
                        >
                            <SelectTrigger
                                id="properties-status"
                                aria-label="Filter by status"
                                className="w-40 max-w-full"
                            >
                                <SelectValue placeholder="All statuses" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    All statuses
                                </SelectItem>
                                {statuses.map((status) => (
                                    <SelectItem
                                        key={status}
                                        value={status}
                                        className="capitalize"
                                    >
                                        {status}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    {hasFilters && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                                setActiveFilters({});
                                searchRef.current?.focus();
                            }}
                        >
                            Clear filters
                        </Button>
                    )}
                </div>
                <p role="status" className="text-sm text-muted-foreground">
                    {properties.length}{' '}
                    {properties.length === 1 ? 'property' : 'properties'} found.
                    {filterSummary
                        ? ` Filters: ${filterSummary}.`
                        : ' All properties.'}
                </p>

                <div
                    role="region"
                    aria-label="Properties table"
                    tabIndex={0}
                    className="overflow-x-auto rounded border"
                >
                    <table className="data-table w-full text-sm">
                        <caption className="sr-only">Properties</caption>
                        <thead className="border-b bg-muted/100">
                            <tr className="text-sm text-muted-foreground">
                                <th className="px-4 py-3 text-left font-semibold">
                                    Name
                                </th>
                                <th className="px-4 py-3 text-left font-semibold">
                                    URL
                                </th>
                                <th className="px-4 py-3 text-left font-semibold">
                                    Organization
                                </th>
                                <th className="px-4 py-3 text-left font-semibold">
                                    Industry
                                </th>
                                <th className="px-4 py-3 text-left font-semibold">
                                    Legal Risk
                                </th>
                                <th className="px-4 py-3 text-left font-semibold">
                                    Status
                                </th>
                                <th className="px-4 py-3">
                                    <span className="sr-only">Actions</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {properties.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={7}
                                        className="text-semibold text-md px-4 py-10 text-center text-muted-foreground"
                                    >
                                        {hasFilters ? (
                                            'No properties match your filters.'
                                        ) : (
                                            <>
                                                No properties yet.{' '}
                                                <Link
                                                    href={
                                                        PropertyController.create()
                                                            .url
                                                    }
                                                    className="text-primary hover:underline"
                                                >
                                                    Add one
                                                </Link>
                                                .
                                            </>
                                        )}
                                    </td>
                                </tr>
                            ) : (
                                properties.map((property) => (
                                    <tr
                                        key={property.id}
                                        className="transition-colors hover:bg-muted/30"
                                    >
                                        <td className="px-4 py-3 font-semibold">
                                            {property.name}
                                        </td>
                                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                                            <a
                                                href={property.base_url}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="hover:underline"
                                            >
                                                {property.base_url}
                                            </a>
                                        </td>
                                        <td className="px-4 py-3 text-xs text-muted-foreground">
                                            {property.organization?.name ?? '—'}
                                        </td>
                                        <td className="px-4 py-3 text-muted-foreground">
                                            {property.industry_label ?? '—'}
                                        </td>
                                        <td className="px-4 py-3">
                                            {property.legal_risk_level ? (
                                                <Badge
                                                    variant={riskVariant(
                                                        property.legal_risk_level,
                                                    )}
                                                    className="capitalize"
                                                >
                                                    {property.legal_risk_level}
                                                </Badge>
                                            ) : (
                                                <span className="text-muted-foreground">
                                                    —
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-muted-foreground capitalize">
                                            {property.status}
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <Link
                                                href={
                                                    PropertyController.show(
                                                        property.id,
                                                    ).url
                                                }
                                                className="text-md font-semibold text-primary hover:underline"
                                            >
                                                View
                                            </Link>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </AppLayout>
    );
}
