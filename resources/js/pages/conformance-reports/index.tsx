import { Head, Link, router, useForm } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import ConformanceReportController from '@/actions/App/Http/Controllers/ConformanceReportController';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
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
import { Textarea } from '@/components/ui/textarea';
import AppLayout from '@/layouts/app-layout';
import type { BreadcrumbItem } from '@/types';

type Property = {
    id: number;
    name: string;
    base_url: string;
};

type ConformanceReportSummary = {
    id: number;
    product_name: string;
    product_version: string | null;
    evaluation_date: string;
    status: 'draft' | 'published';
    property: Property;
};

type PaginatedReports = {
    data: ConformanceReportSummary[];
    current_page: number;
    last_page: number;
    total: number;
    next_page_url: string | null;
    prev_page_url: string | null;
};

type Filters = {
    search: string;
    property_id: string;
    status: string;
};

const emptyFilters: Filters = { search: '', property_id: '', status: '' };

type CreateReportForm = {
    property_id: string;
    product_name: string;
    product_version: string;
    evaluation_methods: string[];
    evaluation_date: string;
};

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'ACR / VPAT Reports',
        href: ConformanceReportController.index.url(),
    },
];

export default function Index({
    reports,
    properties,
    today,
    filters,
}: {
    reports: PaginatedReports;
    properties: Property[];
    today: string;
    filters: Filters;
}) {
    const formRef = useRef<HTMLFormElement>(null);
    const pageHeadingRef = useRef<HTMLHeadingElement>(null);
    const paginationNavigation = useRef(false);
    const currentPage = useRef(reports.current_page);
    const [filterValues, setFilterValues] = useState(filters);
    const filterValuesRef = useRef(filters);
    const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
    const cancelVisit = useRef<(() => void) | null>(null);
    const filterRevision = useRef(0);
    const [isTakingLong, setIsTakingLong] = useState(false);
    const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
    const form = useForm<CreateReportForm>({
        property_id: '',
        product_name: '',
        product_version: '',
        evaluation_methods: [''],
        evaluation_date: today,
    });

    useEffect(() => {
        pageHeadingRef.current?.focus();
    }, []);

    useEffect(() => {
        if (paginationNavigation.current) {
            pageHeadingRef.current?.focus();
            paginationNavigation.current = false;
        }
        currentPage.current = reports.current_page;
    }, [reports.current_page]);

    useEffect(() => {
        function restoreFilters() {
            filterRevision.current += 1;
            if (searchTimeout.current) {
                clearTimeout(searchTimeout.current);
                searchTimeout.current = null;
            }
            cancelVisit.current?.();
            cancelVisit.current = null;
            const query = new URLSearchParams(window.location.search);
            const page = Number(query.get('page') ?? '1');
            paginationNavigation.current =
                Number.isSafeInteger(page) &&
                page > 0 &&
                page !== currentPage.current;
            const propertyId = query.get('property_id') ?? '';
            const status = query.get('status') ?? '';
            const restored = {
                search: (query.get('search') ?? '').trim(),
                property_id: /^\d+$/.test(propertyId) ? propertyId : '',
                status: ['draft', 'published'].includes(status) ? status : '',
            };
            filterValuesRef.current = restored;
            setFilterValues(restored);
        }

        window.addEventListener('popstate', restoreFilters);
        return () => {
            window.removeEventListener('popstate', restoreFilters);
            if (searchTimeout.current) clearTimeout(searchTimeout.current);
            cancelVisit.current?.();
        };
    }, []);

    useEffect(() => {
        if (!form.processing) {
            return;
        }

        const timeout = window.setTimeout(() => setIsTakingLong(true), 2000);

        return () => window.clearTimeout(timeout);
    }, [form.processing]);

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setIsTakingLong(false);
        form.transform((data) => ({
            ...data,
            evaluation_methods: data.evaluation_methods
                .map((method) => method.trim())
                .filter(Boolean),
        }));
        form.post(ConformanceReportController.store.url(), {
            onError: () => {
                requestAnimationFrame(() => {
                    formRef.current
                        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
                        ?.focus();
                });
            },
        });
    }

    const evaluationMethodsError =
        form.errors.evaluation_methods || form.errors['evaluation_methods.0'];
    const hasValidationErrors = Object.keys(form.errors).length > 0;
    const hasFilters = Object.values(filters).some(Boolean);
    const filterDescription = [
        filters.search && `search: ${filters.search}`,
        filters.property_id &&
            `property: ${properties.find((property) => String(property.id) === filters.property_id)?.name ?? 'selected property'}`,
        filters.status && `status: ${filters.status}`,
    ].filter(Boolean);

    function applyFilters(values: Filters) {
        const revision = filterRevision.current;
        router.get(
            ConformanceReportController.index.url(),
            Object.fromEntries(
                Object.entries(values).filter(
                    ([, value]) => value.trim() !== '',
                ),
            ),
            {
                preserveState: true,
                preserveScroll: true,
                onCancelToken: (token) => {
                    cancelVisit.current = () => token.cancel();
                },
                onSuccess: (page) => {
                    if (revision === filterRevision.current) {
                        const appliedFilters = page.props.filters as Filters;
                        filterValuesRef.current = appliedFilters;
                        setFilterValues(appliedFilters);
                    }
                },
                onFinish: () => {
                    if (revision === filterRevision.current) {
                        cancelVisit.current = null;
                    }
                },
            },
        );
    }

    function changeFilters(patch: Partial<Filters>, debounce = false) {
        filterRevision.current += 1;
        if (searchTimeout.current) {
            clearTimeout(searchTimeout.current);
            searchTimeout.current = null;
        }
        cancelVisit.current?.();
        cancelVisit.current = null;
        const values = { ...filterValuesRef.current, ...patch };
        filterValuesRef.current = values;
        setFilterValues(values);
        if (debounce) {
            searchTimeout.current = setTimeout(() => {
                searchTimeout.current = null;
                applyFilters(values);
            }, 350);
        } else {
            applyFilters(values);
        }
    }

    function navigateReportsPage() {
        filterRevision.current += 1;
        if (searchTimeout.current) {
            clearTimeout(searchTimeout.current);
            searchTimeout.current = null;
        }
        cancelVisit.current?.();
        cancelVisit.current = null;
        filterValuesRef.current = filters;
        setFilterValues(filters);
        paginationNavigation.current = true;
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="ACR / VPAT Reports" />

            <div className="flex flex-col gap-6 p-6">
                <header className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1
                            ref={pageHeadingRef}
                            tabIndex={-1}
                            className="text-2xl font-bold"
                        >
                            Accessibility Conformance Reports
                        </h1>
                        <p className="mt-2 text-sm text-muted-foreground">
                            Create a WCAG 2.2 Level A and AA report, review the
                            evidence, and publish an internal report.
                        </p>
                    </div>

                    <Dialog
                        open={isCreateDialogOpen}
                        onOpenChange={(isOpen) => {
                            setIsCreateDialogOpen(isOpen);

                            if (!isOpen) {
                                form.clearErrors();
                            }
                        }}
                    >
                        <DialogTrigger asChild>
                            <Button>
                                <Plus aria-hidden="true" />
                                Create a report
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
                            <DialogHeader>
                                <DialogTitle>Create a report</DialogTitle>
                                <DialogDescription>
                                    Automated scan results provide evidence
                                    only. They do not determine conformance.
                                    {properties.length === 0 && (
                                        <span className="mt-2 block font-medium text-foreground">
                                            Add a property before creating a
                                            conformance report.
                                        </span>
                                    )}
                                </DialogDescription>
                            </DialogHeader>

                            <form
                                ref={formRef}
                                action={ConformanceReportController.store.url()}
                                method="post"
                                onSubmit={submit}
                                className="grid gap-4 md:grid-cols-2"
                            >
                                <p
                                    role="status"
                                    aria-live="polite"
                                    aria-atomic="true"
                                    className={`text-sm font-medium md:col-span-2 ${
                                        hasValidationErrors
                                            ? 'text-[#d0000a] dark:text-destructive'
                                            : 'text-muted-foreground'
                                    }`}
                                >
                                    {hasValidationErrors
                                        ? 'Please correct the errors listed below and submit the form again.'
                                        : form.processing && isTakingLong
                                          ? 'Creating report…'
                                          : ''}
                                </p>

                                <div className="flex flex-col gap-1.5">
                                    <Label htmlFor="property-id">
                                        Property{' '}
                                        <span className="text-sm font-normal text-muted-foreground">
                                            (required)
                                        </span>
                                    </Label>
                                    <Select
                                        name="property_id"
                                        required
                                        value={form.data.property_id}
                                        onValueChange={(value) =>
                                            form.setData('property_id', value)
                                        }
                                    >
                                        <SelectTrigger
                                            id="property-id"
                                            aria-invalid={Boolean(
                                                form.errors.property_id,
                                            )}
                                            aria-describedby={
                                                form.errors.property_id
                                                    ? 'property-id-error'
                                                    : undefined
                                            }
                                        >
                                            <SelectValue placeholder="Choose a property" />
                                        </SelectTrigger>
                                        <SelectContent>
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
                                    {form.errors.property_id && (
                                        <p
                                            id="property-id-error"
                                            className="text-sm text-[#d0000a] dark:text-destructive"
                                        >
                                            {form.errors.property_id}
                                        </p>
                                    )}
                                </div>

                                <div className="flex flex-col gap-1.5">
                                    <Label htmlFor="product-name">
                                        Product or service name{' '}
                                        <span className="text-sm font-normal text-muted-foreground">
                                            (required)
                                        </span>
                                    </Label>
                                    <Input
                                        id="product-name"
                                        name="product_name"
                                        value={form.data.product_name}
                                        onChange={(event) =>
                                            form.setData(
                                                'product_name',
                                                event.target.value,
                                            )
                                        }
                                        required
                                        maxLength={255}
                                        aria-invalid={Boolean(
                                            form.errors.product_name,
                                        )}
                                        aria-describedby={
                                            form.errors.product_name
                                                ? 'product-name-error'
                                                : undefined
                                        }
                                    />
                                    {form.errors.product_name && (
                                        <p
                                            id="product-name-error"
                                            className="text-sm text-[#d0000a] dark:text-destructive"
                                        >
                                            {form.errors.product_name}
                                        </p>
                                    )}
                                </div>

                                <div className="flex flex-col gap-1.5">
                                    <Label htmlFor="product-version">
                                        Product version{' '}
                                        <span className="font-normal text-muted-foreground">
                                            (optional)
                                        </span>
                                    </Label>
                                    <Input
                                        id="product-version"
                                        name="product_version"
                                        value={form.data.product_version}
                                        onChange={(event) =>
                                            form.setData(
                                                'product_version',
                                                event.target.value,
                                            )
                                        }
                                        maxLength={100}
                                        aria-invalid={Boolean(
                                            form.errors.product_version,
                                        )}
                                        aria-describedby={
                                            form.errors.product_version
                                                ? 'product-version-error'
                                                : undefined
                                        }
                                    />
                                    {form.errors.product_version && (
                                        <p
                                            id="product-version-error"
                                            className="text-sm text-[#d0000a] dark:text-destructive"
                                        >
                                            {form.errors.product_version}
                                        </p>
                                    )}
                                </div>

                                <div className="flex flex-col gap-1.5">
                                    <Label htmlFor="evaluation-date">
                                        Evaluation date{' '}
                                        <span className="text-sm font-normal text-muted-foreground">
                                            (required)
                                        </span>
                                    </Label>
                                    <Input
                                        id="evaluation-date"
                                        name="evaluation_date"
                                        type="date"
                                        value={form.data.evaluation_date}
                                        onChange={(event) =>
                                            form.setData(
                                                'evaluation_date',
                                                event.target.value,
                                            )
                                        }
                                        required
                                        max={today}
                                        aria-invalid={Boolean(
                                            form.errors.evaluation_date,
                                        )}
                                        aria-describedby={
                                            form.errors.evaluation_date
                                                ? 'evaluation-date-error'
                                                : undefined
                                        }
                                    />
                                    {form.errors.evaluation_date && (
                                        <p
                                            id="evaluation-date-error"
                                            className="text-sm text-[#d0000a] dark:text-destructive"
                                        >
                                            {form.errors.evaluation_date}
                                        </p>
                                    )}
                                </div>

                                <div className="flex flex-col gap-1.5 md:col-span-2">
                                    <Label htmlFor="evaluation-methods">
                                        Evaluation methods{' '}
                                        <span className="text-sm font-normal text-muted-foreground">
                                            (required)
                                        </span>
                                    </Label>
                                    <Textarea
                                        id="evaluation-methods"
                                        name="evaluation_methods"
                                        value={form.data.evaluation_methods.join(
                                            '\n',
                                        )}
                                        onChange={(event) =>
                                            form.setData(
                                                'evaluation_methods',
                                                event.target.value.split(
                                                    /\r?\n/,
                                                ),
                                            )
                                        }
                                        required
                                        aria-invalid={Boolean(
                                            evaluationMethodsError,
                                        )}
                                        aria-describedby={[
                                            'evaluation-methods-help',
                                            evaluationMethodsError
                                                ? 'evaluation-methods-error'
                                                : '',
                                        ]
                                            .filter(Boolean)
                                            .join(' ')}
                                    />
                                    <p
                                        id="evaluation-methods-help"
                                        className="text-sm text-muted-foreground"
                                    >
                                        Enter one method per line, such as
                                        manual keyboard testing or automated
                                        checks.
                                    </p>
                                    {evaluationMethodsError && (
                                        <p
                                            id="evaluation-methods-error"
                                            className="text-sm text-[#d0000a] dark:text-destructive"
                                        >
                                            {evaluationMethodsError}
                                        </p>
                                    )}
                                </div>

                                <div className="flex flex-col gap-2 sm:flex-row sm:justify-end md:col-span-2">
                                    <DialogClose asChild>
                                        <Button type="button" variant="outline">
                                            Cancel
                                        </Button>
                                    </DialogClose>
                                    <Button
                                        type="submit"
                                        disabled={
                                            form.processing ||
                                            properties.length === 0
                                        }
                                    >
                                        {form.processing
                                            ? 'Creating report…'
                                            : 'Create draft report'}
                                    </Button>
                                </div>
                            </form>
                        </DialogContent>
                    </Dialog>
                </header>

                <section
                    aria-labelledby="reports-heading"
                    className="flex flex-col gap-4"
                >
                    <div>
                        <h2
                            id="reports-heading"
                            className="text-lg font-semibold"
                        >
                            Saved reports
                        </h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Drafts remain editable until they are published.
                        </p>
                    </div>

                    <form
                        action={ConformanceReportController.index.url()}
                        method="get"
                        aria-label="Filter reports"
                        onSubmit={(event) => {
                            event.preventDefault();
                        }}
                        className="flex flex-wrap items-end gap-3"
                    >
                        <div className="grid gap-1.5">
                            <Label htmlFor="report-search">
                                Search reports
                            </Label>
                            <Input
                                id="report-search"
                                name="search"
                                type="search"
                                placeholder="Product, version, or property"
                                value={filterValues.search}
                                onChange={(event) =>
                                    changeFilters(
                                        { search: event.target.value },
                                        true,
                                    )
                                }
                                className="w-full sm:w-64"
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="report-property">Property</Label>
                            <Select
                                name="property_id"
                                value={filterValues.property_id || 'all'}
                                onValueChange={(value) =>
                                    changeFilters({
                                        property_id:
                                            value === 'all' ? '' : value,
                                    })
                                }
                            >
                                <SelectTrigger
                                    id="report-property"
                                    className="w-48"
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
                        <div className="grid gap-1.5">
                            <Label htmlFor="report-status">Status</Label>
                            <Select
                                name="status"
                                value={filterValues.status || 'all'}
                                onValueChange={(value) =>
                                    changeFilters({
                                        status: value === 'all' ? '' : value,
                                    })
                                }
                            >
                                <SelectTrigger
                                    id="report-status"
                                    className="w-40"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">
                                        All statuses
                                    </SelectItem>
                                    <SelectItem value="draft">Draft</SelectItem>
                                    <SelectItem value="published">
                                        Published
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => changeFilters(emptyFilters)}
                        >
                            Clear filters
                        </Button>
                    </form>

                    <p
                        role="status"
                        aria-atomic="true"
                        className="text-sm text-muted-foreground"
                    >
                        {reports.total}{' '}
                        {reports.total === 1 ? 'report' : 'reports'} found.{' '}
                        {filterDescription.length > 0
                            ? `Filters: ${filterDescription.join('; ')}.`
                            : 'All reports.'}
                    </p>
                    <p className="text-sm text-muted-foreground">
                        Scroll horizontally to view all report columns.
                    </p>
                    <div
                        role="region"
                        aria-label="Scrollable saved reports table"
                        tabIndex={0}
                        className="overflow-x-auto rounded-lg border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                        <table className="w-full min-w-[42rem] text-left text-sm">
                            <caption className="sr-only">
                                Saved accessibility conformance reports
                            </caption>
                            <thead className="border-b bg-muted/50">
                                <tr>
                                    <th
                                        scope="col"
                                        className="px-4 py-3 font-medium"
                                    >
                                        Product
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-4 py-3 font-medium"
                                    >
                                        Property
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-4 py-3 font-medium"
                                    >
                                        Evaluation date
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-4 py-3 font-medium"
                                    >
                                        Status
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-4 py-3 font-medium"
                                    >
                                        <span className="sr-only">Actions</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {reports.data.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={5}
                                            className="px-4 py-8 text-center text-muted-foreground"
                                        >
                                            {hasFilters
                                                ? 'No conformance reports match your filters.'
                                                : 'No conformance reports yet.'}
                                        </td>
                                    </tr>
                                ) : (
                                    reports.data.map((report) => (
                                        <tr key={report.id}>
                                            <th
                                                scope="row"
                                                className="px-4 py-3 font-medium"
                                            >
                                                <Link
                                                    href={ConformanceReportController.show.url(
                                                        { report: report.id },
                                                    )}
                                                    className="text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                                                >
                                                    {report.product_name}
                                                    {report.product_version
                                                        ? ` (${report.product_version})`
                                                        : ''}
                                                </Link>
                                            </th>
                                            <td className="px-4 py-3">
                                                {report.property.name}
                                            </td>
                                            <td className="px-4 py-3">
                                                {report.evaluation_date}
                                            </td>
                                            <td className="px-4 py-3">
                                                <Badge
                                                    variant={
                                                        report.status ===
                                                        'published'
                                                            ? 'default'
                                                            : 'secondary'
                                                    }
                                                >
                                                    {report.status ===
                                                    'published'
                                                        ? 'Published'
                                                        : 'Draft'}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <Link
                                                    href={ConformanceReportController.show.url(
                                                        { report: report.id },
                                                    )}
                                                    aria-label={`View report for ${report.product_name}`}
                                                    className="inline-flex min-h-6 items-center text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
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

                    {(reports.prev_page_url || reports.next_page_url) && (
                        <nav
                            aria-label="Report list pages"
                            className="flex items-center justify-between text-sm"
                        >
                            {reports.prev_page_url ? (
                                <Link
                                    href={reports.prev_page_url}
                                    onClick={navigateReportsPage}
                                    className="text-primary underline-offset-4 hover:underline"
                                >
                                    Previous reports
                                </Link>
                            ) : (
                                <span />
                            )}
                            <span className="text-muted-foreground">
                                Page {reports.current_page} of{' '}
                                {reports.last_page}
                            </span>
                            {reports.next_page_url ? (
                                <Link
                                    href={reports.next_page_url}
                                    onClick={navigateReportsPage}
                                    className="text-primary underline-offset-4 hover:underline"
                                >
                                    Next reports
                                </Link>
                            ) : (
                                <span />
                            )}
                        </nav>
                    )}
                </section>
            </div>
        </AppLayout>
    );
}
