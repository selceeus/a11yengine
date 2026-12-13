import { Head, Link, router, useForm } from '@inertiajs/react';
import { Bot, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as AuditController from '@/actions/App/Http/Controllers/AuditController';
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
import AppLayout from '@/layouts/app-layout';
import type { BreadcrumbItem } from '@/types';

type Property = { id: number; name: string };

type Audit = {
    id: number;
    title: string;
    status: 'pending' | 'processing' | 'completed' | 'failed';
    overall_score: number | null;
    generated_at: string | null;
    created_at: string;
    property: Property | null;
};

type PaginatedAudits = {
    data: Audit[];
    current_page: number;
    last_page: number;
    total: number;
    next_page_url: string | null;
    prev_page_url: string | null;
};

type Filters = {
    property_id: string;
    search: string;
    status: string;
};

const emptyFilters: Filters = { property_id: '', search: '', status: '' };

const breadcrumbs: BreadcrumbItem[] = [{ title: 'Audits', href: '/audits' }];

function statusVariant(
    status: Audit['status'],
): 'default' | 'secondary' | 'destructive' | 'outline' {
    switch (status) {
        case 'completed':
            return 'default';
        case 'processing':
            return 'secondary';
        case 'failed':
            return 'destructive';
        default:
            return 'outline';
    }
}

export default function Index({
    audits,
    properties,
    filters = emptyFilters,
}: {
    audits: PaginatedAudits;
    properties: Property[];
    filters?: Filters;
}) {
    const [dialogOpen, setDialogOpen] = useState(false);
    const [draftFilters, setDraftFilters] = useState(filters);
    const searchRef = useRef<HTMLInputElement>(null);
    const searchTimer = useRef<number | null>(null);
    const draftRevision = useRef(0);
    const settledRevision = useRef(0);
    const { data, setData, post, processing, errors, reset } = useForm({
        property_id: '',
        title: '',
    });

    useEffect(() => {
        function cancelSearch() {
            if (searchTimer.current !== null) {
                window.clearTimeout(searchTimer.current);
                searchTimer.current = null;
            }
        }

        function restoreHistory() {
            cancelSearch();
            draftRevision.current += 1;
            settledRevision.current = draftRevision.current;
        }

        window.addEventListener('popstate', restoreHistory);
        const removeListener = router.on('navigate', (event) => {
            if (
                event.detail.page.component === 'audits/index' &&
                draftRevision.current === settledRevision.current
            ) {
                setDraftFilters(event.detail.page.props.filters as Filters);
            }
        });

        return () => {
            cancelSearch();
            window.removeEventListener('popstate', restoreHistory);
            removeListener();
        };
    }, []);

    function applyFilters(next: Filters, revision: number) {
        const query = Object.fromEntries(
            Object.entries(next).filter(([, value]) => value !== ''),
        );
        router.get(AuditController.index().url, query, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
            onSuccess: (page) => {
                if (revision === draftRevision.current) {
                    settledRevision.current = revision;
                    setDraftFilters(page.props.filters as Filters);
                }
            },
            onFinish: () => {
                if (revision === draftRevision.current) {
                    settledRevision.current = revision;
                }
            },
        });
    }

    function updateFilters(patch: Partial<Filters>, debounce = false) {
        if (searchTimer.current !== null) {
            window.clearTimeout(searchTimer.current);
            searchTimer.current = null;
        }

        const revision = ++draftRevision.current;
        const next = { ...draftFilters, ...patch };
        setDraftFilters(next);

        if (debounce) {
            searchTimer.current = window.setTimeout(() => {
                searchTimer.current = null;
                applyFilters(next, revision);
            }, 350);
        } else {
            applyFilters(next, revision);
        }
    }

    const filterSummary = [
        filters.search && `title: ${filters.search}`,
        filters.property_id &&
            `property: ${properties.find((property) => String(property.id) === filters.property_id)?.name ?? filters.property_id}`,
        filters.status && `status: ${filters.status}`,
    ]
        .filter(Boolean)
        .join(', ');

    function submit(e: React.FormEvent) {
        e.preventDefault();
        post('/audits', {
            onSuccess: () => {
                setDialogOpen(false);
                reset();
            },
        });
    }

    function deleteAudit(audit: Audit) {
        if (!confirm(`Delete "${audit.title}"? This cannot be undone.`)) {
            return;
        }
        router.delete(`/audits/${audit.id}`);
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Audits" />

            <Dialog
                open={dialogOpen}
                onOpenChange={(open) => {
                    setDialogOpen(open);
                    if (!open) reset();
                }}
            >
                <div className="flex flex-col gap-6 p-6">
                    <div className="flex items-center justify-between">
                        <div>
                            <h1 className="mb-4 text-2xl font-bold">
                                Accessibility Audits
                            </h1>
                            <p className="text-sm">
                                Automated accessibility analysis for your
                                properties.
                            </p>
                        </div>
                        <DialogTrigger asChild>
                            <Button>
                                <Bot className="mr-2 h-4 w-4" />
                                Generate audit
                            </Button>
                        </DialogTrigger>
                    </div>

                    <form
                        role="search"
                        aria-label="Filter audits"
                        className="flex flex-wrap items-end gap-3"
                        onSubmit={(event) => event.preventDefault()}
                    >
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="audit-search">Search titles</Label>
                            <Input
                                ref={searchRef}
                                id="audit-search"
                                type="search"
                                value={draftFilters.search}
                                onChange={(event) =>
                                    updateFilters(
                                        { search: event.target.value },
                                        true,
                                    )
                                }
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="audit-property-filter">
                                Property
                            </Label>
                            <Select
                                value={draftFilters.property_id || 'all'}
                                onValueChange={(value) =>
                                    updateFilters({
                                        property_id:
                                            value === 'all' ? '' : value,
                                    })
                                }
                            >
                                <SelectTrigger
                                    id="audit-property-filter"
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
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="audit-status-filter">Status</Label>
                            <Select
                                value={draftFilters.status || 'all'}
                                onValueChange={(value) =>
                                    updateFilters({
                                        status: value === 'all' ? '' : value,
                                    })
                                }
                            >
                                <SelectTrigger
                                    id="audit-status-filter"
                                    className="w-40"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">
                                        All statuses
                                    </SelectItem>
                                    <SelectItem value="pending">
                                        Pending
                                    </SelectItem>
                                    <SelectItem value="processing">
                                        Processing
                                    </SelectItem>
                                    <SelectItem value="completed">
                                        Completed
                                    </SelectItem>
                                    <SelectItem value="failed">
                                        Failed
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                                updateFilters(emptyFilters);
                                searchRef.current?.focus();
                            }}
                        >
                            Clear filters
                        </Button>
                    </form>

                    <p role="status" className="text-sm text-muted-foreground">
                        {audits.total} {audits.total === 1 ? 'audit' : 'audits'}{' '}
                        found.{' '}
                        {filterSummary
                            ? `Filters: ${filterSummary}.`
                            : 'No filters applied.'}{' '}
                        Page {audits.current_page} of {audits.last_page}.
                    </p>

                    <div className="rounded border">
                        <table className="data-table w-full text-sm">
                            <thead className="border-b bg-muted/50">
                                <tr className="text-xs text-muted-foreground">
                                    <th className="px-4 py-3 text-left font-medium">
                                        Title
                                    </th>
                                    <th className="px-4 py-3 text-left font-medium">
                                        Property
                                    </th>
                                    <th className="px-4 py-3 text-left font-medium">
                                        Status
                                    </th>
                                    <th className="px-4 py-3 text-right font-medium">
                                        Score
                                    </th>
                                    <th className="px-4 py-3 text-left font-medium">
                                        Generated
                                    </th>
                                    <th className="px-4 py-3">
                                        <span className="sr-only">Actions</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {audits.data.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-4 py-10 text-center text-sm text-muted-foreground"
                                        >
                                            {Object.values(filters).some(
                                                Boolean,
                                            )
                                                ? 'No audits match your filters.'
                                                : 'No audits yet. Click "Generate audit" to create one.'}
                                        </td>
                                    </tr>
                                ) : (
                                    audits.data.map((audit) => (
                                        <tr
                                            key={audit.id}
                                            className="transition-colors hover:bg-muted/30"
                                        >
                                            <td className="px-4 py-3 font-medium">
                                                {audit.title}
                                            </td>
                                            <td className="px-4 py-3 text-muted-foreground">
                                                {audit.property?.name ?? '—'}
                                            </td>
                                            <td className="px-4 py-3">
                                                <Badge
                                                    variant={statusVariant(
                                                        audit.status,
                                                    )}
                                                >
                                                    {audit.status}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3 text-right tabular-nums">
                                                {audit.overall_score !== null
                                                    ? `${audit.overall_score}/100`
                                                    : '—'}
                                            </td>
                                            <td className="px-4 py-3 text-muted-foreground">
                                                {audit.generated_at
                                                    ? new Date(
                                                          audit.generated_at,
                                                      ).toLocaleString()
                                                    : '—'}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex items-center justify-end gap-3">
                                                    <Link
                                                        href={`/audits/${audit.id}`}
                                                        className="text-sm text-primary hover:underline"
                                                    >
                                                        View
                                                    </Link>
                                                    <button
                                                        onClick={() =>
                                                            deleteAudit(audit)
                                                        }
                                                        className="cursor-pointer text-muted-foreground hover:text-destructive"
                                                        aria-label="Delete audit"
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    {(audits.prev_page_url || audits.next_page_url) && (
                        <div className="flex items-center justify-between text-sm">
                            {audits.prev_page_url ? (
                                <Link
                                    href={audits.prev_page_url}
                                    className="text-primary hover:underline"
                                >
                                    Previous
                                </Link>
                            ) : (
                                <span />
                            )}
                            <span className="text-muted-foreground">
                                Page {audits.current_page} of {audits.last_page}
                            </span>
                            {audits.next_page_url ? (
                                <Link
                                    href={audits.next_page_url}
                                    className="text-primary hover:underline"
                                >
                                    Next
                                </Link>
                            ) : (
                                <span />
                            )}
                        </div>
                    )}
                </div>

                {/* Generate Audit Dialog */}
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Generate Audit</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={submit} className="flex flex-col gap-4">
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="property_id">
                                Property (required)
                            </Label>
                            <Select
                                value={data.property_id}
                                onValueChange={(v) => setData('property_id', v)}
                                required
                            >
                                <SelectTrigger
                                    id="property_id"
                                    className="cursor-pointer"
                                    aria-invalid={!!errors.property_id}
                                    aria-describedby={
                                        errors.property_id
                                            ? 'property-id-error'
                                            : undefined
                                    }
                                >
                                    <SelectValue placeholder="Select a property…" />
                                </SelectTrigger>
                                <SelectContent>
                                    {properties.map((p) => (
                                        <SelectItem
                                            className="cursor-pointer"
                                            key={p.id}
                                            value={String(p.id)}
                                        >
                                            {p.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {errors.property_id && (
                                <p
                                    id="property-id-error"
                                    className="text-xs text-destructive"
                                >
                                    {errors.property_id}
                                </p>
                            )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="title">
                                Title{' '}
                                <span className="text-xs text-muted-foreground">
                                    (optional)
                                </span>
                            </Label>
                            <Input
                                id="title"
                                value={data.title}
                                onChange={(e) =>
                                    setData('title', e.target.value)
                                }
                                placeholder="Auto-generated if left blank"
                            />
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => {
                                    setDialogOpen(false);
                                    reset();
                                }}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={processing || !data.property_id}
                            >
                                {processing ? 'Generating…' : 'Generate'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}
