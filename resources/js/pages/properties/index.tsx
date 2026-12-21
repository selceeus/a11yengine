import { Form, Head, Link, router } from '@inertiajs/react';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import * as PropertyController from '@/actions/App/Http/Controllers/PropertyController';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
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

type PaginatedProperties = {
    data: Property[];
    current_page: number;
    last_page: number;
    prev_page_url: string | null;
    next_page_url: string | null;
    total: number;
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
    availableOrganizations,
    canCreateProperty,
    openCreateDialog,
}: {
    properties: PaginatedProperties;
    filters?: Filters;
    organizations: Organization[];
    industries: { value: string; label: string }[];
    statuses: string[];
    availableOrganizations: Organization[];
    canCreateProperty: boolean;
    openCreateDialog: boolean;
}) {
    const [activeFilters, setActiveFilters] = useState<Filters>(filters);
    const firstRender = useRef(true);
    const searchRef = useRef<HTMLInputElement>(null);
    const [createOpen, setCreateOpen] = useState(openCreateDialog);
    const createContentRef = useRef<HTMLDivElement>(null);
    const createTriggerRef = useRef<HTMLButtonElement>(null);
    const primaryTriggerRef = useRef<HTMLButtonElement>(null);

    function openCreate(event: MouseEvent<HTMLButtonElement>) {
        createTriggerRef.current = event.currentTarget;
        setCreateOpen(true);
    }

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
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="mb-4 text-2xl font-bold">Properties</h1>
                    {canCreateProperty && (
                        <Button
                            ref={primaryTriggerRef}
                            onClick={openCreate}
                            aria-haspopup="dialog"
                        >
                            Add property
                        </Button>
                    )}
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
                    {properties.total}{' '}
                    {properties.total === 1 ? 'property' : 'properties'} found.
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
                            {properties.data.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={7}
                                        className="text-semibold text-md px-4 py-10 text-center text-muted-foreground"
                                    >
                                        {hasFilters ? (
                                            'No properties match your filters.'
                                        ) : (
                                            <>
                                                No properties yet.
                                                {canCreateProperty && (
                                                    <>
                                                        {' '}
                                                        <button
                                                            type="button"
                                                            onClick={openCreate}
                                                            aria-haspopup="dialog"
                                                            className="text-primary underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2"
                                                        >
                                                            Add one
                                                        </button>
                                                        .
                                                    </>
                                                )}
                                            </>
                                        )}
                                    </td>
                                </tr>
                            ) : (
                                properties.data.map((property) => (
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
                {properties.last_page > 1 && (
                    <nav
                        aria-label="Properties pagination"
                        className="flex items-center justify-between gap-3"
                    >
                        {properties.prev_page_url ? (
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => router.get(properties.prev_page_url!)}
                            >
                                Previous
                            </Button>
                        ) : (
                            <span />
                        )}
                        <span className="text-sm text-muted-foreground">
                            Page {properties.current_page} of {properties.last_page}
                        </span>
                        {properties.next_page_url ? (
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => router.get(properties.next_page_url!)}
                            >
                                Next
                            </Button>
                        ) : (
                            <span />
                        )}
                    </nav>
                )}
            </div>
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogContent
                    ref={createContentRef}
                    className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md"
                    onCloseAutoFocus={(event) => {
                        const focusTarget = createTriggerRef.current
                            ?.isConnected
                            ? createTriggerRef.current
                            : (primaryTriggerRef.current ?? searchRef.current);
                        if (focusTarget?.isConnected) {
                            event.preventDefault();
                            focusTarget.focus();
                        }
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>Add property</DialogTitle>
                        <DialogDescription>
                            Create a property for an organization.
                        </DialogDescription>
                    </DialogHeader>
                    <Form
                        {...PropertyController.store.form()}
                        className="space-y-5"
                        onSuccess={() => setCreateOpen(false)}
                        onError={() => {
                            requestAnimationFrame(() =>
                                createContentRef.current
                                    ?.querySelector<HTMLElement>(
                                        '[aria-invalid="true"]',
                                    )
                                    ?.focus(),
                            );
                        }}
                    >
                        {({ errors, processing, clearErrors }) => (
                            <>
                                <div className="grid gap-2">
                                    <Label htmlFor="create-property-organization">
                                        Organization (required)
                                    </Label>
                                    <Select
                                        name="organization_id"
                                        onValueChange={() =>
                                            clearErrors('organization_id')
                                        }
                                    >
                                        <SelectTrigger
                                            id="create-property-organization"
                                            aria-required="true"
                                            aria-invalid={
                                                errors.organization_id
                                                    ? true
                                                    : undefined
                                            }
                                            aria-describedby={
                                                errors.organization_id
                                                    ? 'create-property-organization-error'
                                                    : undefined
                                            }
                                        >
                                            <SelectValue placeholder="Select an organization…" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {availableOrganizations.map(
                                                (org) => (
                                                    <SelectItem
                                                        key={org.id}
                                                        value={String(org.id)}
                                                    >
                                                        {org.name}
                                                    </SelectItem>
                                                ),
                                            )}
                                        </SelectContent>
                                    </Select>
                                    <InputError
                                        id="create-property-organization-error"
                                        message={errors.organization_id}
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="create-property-name">
                                        Property name (required)
                                    </Label>
                                    <Input
                                        id="create-property-name"
                                        name="name"
                                        placeholder="e.g. Main website"
                                        required
                                        aria-invalid={
                                            errors.name ? true : undefined
                                        }
                                        aria-describedby={
                                            errors.name
                                                ? 'create-property-name-error'
                                                : undefined
                                        }
                                        onChange={() => clearErrors('name')}
                                    />
                                    <InputError
                                        id="create-property-name-error"
                                        message={errors.name}
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="create-property-url">
                                        Base URL (required)
                                    </Label>
                                    <Input
                                        id="create-property-url"
                                        name="base_url"
                                        type="url"
                                        placeholder="https://example.com"
                                        required
                                        aria-invalid={
                                            errors.base_url ? true : undefined
                                        }
                                        aria-describedby={
                                            errors.base_url
                                                ? 'create-property-url-error'
                                                : undefined
                                        }
                                        onChange={() => clearErrors('base_url')}
                                    />
                                    <InputError
                                        id="create-property-url-error"
                                        message={errors.base_url}
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="create-property-industry">
                                        Industry (optional)
                                    </Label>
                                    <Select
                                        name="industry"
                                        onValueChange={() =>
                                            clearErrors('industry')
                                        }
                                    >
                                        <SelectTrigger
                                            id="create-property-industry"
                                            aria-invalid={
                                                errors.industry
                                                    ? true
                                                    : undefined
                                            }
                                            aria-describedby={
                                                errors.industry
                                                    ? 'create-property-industry-help create-property-industry-error'
                                                    : 'create-property-industry-help'
                                            }
                                        >
                                            <SelectValue placeholder="Select an industry…" />
                                        </SelectTrigger>
                                        <SelectContent>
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
                                    <p
                                        id="create-property-industry-help"
                                        className="text-xs text-muted-foreground"
                                    >
                                        Used to assess legal risk based on ADA
                                        lawsuit data for your sector.
                                    </p>
                                    <InputError
                                        id="create-property-industry-error"
                                        message={errors.industry}
                                    />
                                </div>
                                <div className="flex flex-wrap justify-end gap-2">
                                    <DialogClose asChild>
                                        <Button type="button" variant="outline">
                                            Cancel
                                        </Button>
                                    </DialogClose>
                                    <Button type="submit" disabled={processing}>
                                        {processing
                                            ? 'Saving…'
                                            : 'Add property'}
                                    </Button>
                                </div>
                            </>
                        )}
                    </Form>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}
