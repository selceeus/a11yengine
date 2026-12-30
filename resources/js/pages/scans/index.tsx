import { Head, Link, router, useForm, usePoll } from '@inertiajs/react';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as PropertyController from '@/actions/App/Http/Controllers/PropertyController';
import ScanController from '@/actions/App/Http/Controllers/ScanController';
import InputError from '@/components/input-error';
import JourneyReview from '@/components/journey-review';
import { ScanStatusBadge } from '@/components/ScanStatusBadge';
import ScheduledScanForm from '@/components/scheduled-scan-form';
import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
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
import { Spinner } from '@/components/ui/spinner';
import { useDialogFocusReturn } from '@/hooks/use-dialog-focus-return';
import AppLayout from '@/layouts/app-layout';
import { SEVERITY_COLOURS } from '@/lib/scan-presentation';
import type { ScanStatus, SeverityRow } from '@/lib/scan-presentation';
import type { BreadcrumbItem } from '@/types';
import type { JourneySummary } from '@/types/journey';

type Property = {
    id: number;
    name: string;
    base_url: string;
    max_pages?: number;
    discover_sitemap?: boolean;
};

type Scan = {
    id: number;
    status: ScanStatus;
    pages_scanned: number | null;
    pages_discovered: number | null;
    total_violations: number | null;
    created_at: string;
    target_url: string | null;
    scan_journey_id: number | null;
    property: Property | null;
    canDelete: boolean;
};

type LighthouseAverages = {
    performance: number | null;
    accessibility: number | null;
    best_practices: number | null;
    seo: number | null;
};

type PdfStats = { total: number; violations: number };

type OverviewState =
    | { open: false }
    | { open: true; scanId: number; scanName: string; loading: true }
    | {
          open: true;
          scanId: number;
          scanName: string;
          loading: false;
          severityBreakdown: SeverityRow[];
          lighthouseAverages: LighthouseAverages | null;
          pdfStats: PdfStats;
          screenReaderViolations: number;
      };

type PropertyGroup = {
    propertyId: number | null;
    propertyName: string;
    propertyUrl: string | null;
    scans: Scan[];
};

type ScanResults = {
    data: Scan[];
    total: number;
};

type PropertyPagination = {
    current_page: number;
    last_page: number;
    prev_page_url: string | null;
    next_page_url: string | null;
    total: number;
};

type ScanFilters = {
    search: string;
    property: string;
    status: string;
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Scans', href: ScanController.index().url },
];

export default function Index({
    scans,
    propertyPagination,
    properties,
    filters,
}: {
    scans: ScanResults;
    propertyPagination: PropertyPagination;
    properties: Property[];
    filters: ScanFilters;
}) {
    const scanRows = scans.data;
    const { rememberOpener, restoreFocus } = useDialogFocusReturn();
    const formRef = useRef<HTMLFormElement>(null);
    const journeyRequest = useRef(0);
    const [errorAttempt, setErrorAttempt] = useState(0);
    const { data, setData, transform, post, processing, errors, clearErrors } =
        useForm({
            property_id: '',
            target_url: '',
            scan_journey_id: '',
            journey_fingerprint: '',
            actions_acknowledged: false,
            scan_config: {
                max_pages: '50',
                discover_sitemap: true,
            },
        });
    const [scanMode, setScanMode] = useState<'full' | 'single' | 'journey'>(
        'full',
    );
    const [journeys, setJourneys] = useState<JourneySummary[]>([]);
    const [journeyLoadState, setJourneyLoadState] = useState<
        'idle' | 'loading' | 'error'
    >('idle');
    const [overview, setOverview] = useState<OverviewState>({ open: false });
    const [activeFilters, setActiveFilters] = useState(filters);
    const [expandedGroups, setExpandedGroups] = useState<{
        signature: string;
        values: string[];
    } | null>(null);
    const firstFilterRender = useRef(true);
    const [filterAnnouncement, setFilterAnnouncement] = useState('');
    const [filterError, setFilterError] = useState('');
    const filterSearchRef = useRef<HTMLInputElement>(null);
    const previousFilterSignature = useRef(JSON.stringify(filters));
    const pendingClearAnnouncement = useRef(false);
    const selectedJourney = journeys.find(
        (journey) => String(journey.id) === data.scan_journey_id,
    );

    useLayoutEffect(() => {
        if (errorAttempt > 0) {
            formRef.current
                ?.querySelector<HTMLElement>('[aria-invalid="true"]')
                ?.focus();
        }
    }, [errorAttempt]);

    const scanProperties = useMemo(() => {
        const options = new Map<number, Property>();
        for (const property of properties) {
            options.set(property.id, property);
        }
        for (const scan of scanRows) {
            if (scan.property) {
                options.set(scan.property.id, scan.property);
            }
        }

        return Array.from(options.values()).sort((a, b) =>
            a.name.localeCompare(b.name),
        );
    }, [properties, scanRows]);
    useEffect(() => {
        if (firstFilterRender.current) {
            firstFilterRender.current = false;
            return;
        }

        let cancel: (() => void) | undefined;
        const timeout = window.setTimeout(() => {
            const query = Object.fromEntries(
                Object.entries(activeFilters).filter(
                    ([, value]) => value.trim() !== '' && value !== 'all',
                ),
            );
            router.get(ScanController.index().url, query, {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onStart: () => setFilterError(''),
                onError: (errors) => {
                    setFilterError(Object.values(errors).join(' '));
                },
                onCancelToken: (token) => {
                    cancel = () => token.cancel();
                },
            });
        }, 350);

        return () => {
            window.clearTimeout(timeout);
            cancel?.();
        };
    }, [activeFilters]);

    const {
        search: scanSearch,
        property: propertyFilter,
        status: statusFilter,
    } = activeFilters;
    function updateFilter(key: keyof ScanFilters, value: string) {
        setActiveFilters((current) => ({ ...current, [key]: value }));
    }

    const hasFilters =
        Boolean(scanSearch.trim()) ||
        propertyFilter !== 'all' ||
        statusFilter !== 'all';
    const filterSignature = JSON.stringify(filters);
    const hasAppliedFilters =
        Boolean(filters.search) ||
        filters.property !== 'all' ||
        filters.status !== 'all';
    const filtersPending =
        scanSearch.trim() !== filters.search ||
        propertyFilter !== filters.property ||
        statusFilter !== filters.status;

    useEffect(() => {
        if (filtersPending) {
            return;
        }
        const filtersChanged =
            previousFilterSignature.current !== filterSignature;
        previousFilterSignature.current = filterSignature;
        if (filtersChanged) {
            pendingClearAnnouncement.current = !hasAppliedFilters;
        }
        if (!hasAppliedFilters && !pendingClearAnnouncement.current) {
            return;
        }
        const timeout = window.setTimeout(() => {
            pendingClearAnnouncement.current = false;
            const details = [
                filters.search && `search: ${filters.search}`,
                filters.property !== 'all' &&
                    `property: ${scanProperties.find((property) => String(property.id) === filters.property)?.name ?? 'Unknown Property'}`,
                filters.status !== 'all' && `status: ${filters.status}`,
            ]
                .filter(Boolean)
                .join(', ');
            setFilterAnnouncement(
                `${scans.total} ${scans.total === 1 ? 'scan' : 'scans'} found. ${details ? `Filters: ${details}.` : 'All filters cleared.'}`,
            );
        }, 500);
        return () => window.clearTimeout(timeout);
    }, [
        scans.total,
        filters,
        scanProperties,
        filterSignature,
        hasAppliedFilters,
        filtersPending,
    ]);

    const propertyGroups = useMemo<PropertyGroup[]>(() => {
        const map = new Map<number | null, PropertyGroup>();

        for (const scan of scanRows) {
            const key = scan.property?.id ?? null;
            if (!map.has(key)) {
                map.set(key, {
                    propertyId: key,
                    propertyName: scan.property?.name ?? 'Unknown Property',
                    propertyUrl: scan.property?.base_url ?? null,
                    scans: [],
                });
            }
            map.get(key)!.scans.push(scan);
        }

        return Array.from(map.values());
    }, [scanRows]);

    const firstGroupId = propertyGroups[0]?.propertyId;
    const accordionSignature = `${filterSignature}:${propertyPagination.current_page}`;

    const [scanDialogOpen, setScanDialogOpen] = useState(false);
    const [scheduleOpen, setScheduleOpen] = useState(false);
    const [scheduleSaved, setScheduleSaved] = useState(false);

    function openScheduleDialog() {
        setScheduleSaved(false);
        setScheduleOpen(true);
    }

    const hasActiveScans = scanRows.some(
        (s) => s.status === 'pending' || s.status === 'running',
    );
    const scanFormStatus = !data.property_id
        ? 'Select a property to enable Start scan.'
        : scanMode === 'single' && !data.target_url
          ? 'Enter a page URL to enable Start scan.'
          : scanMode === 'journey' &&
              journeyLoadState === 'idle' &&
              !selectedJourney
            ? journeys.length === 0
                ? 'Create a journey for this property before starting a scan.'
                : 'Select a journey to enable Start scan.'
            : selectedJourney?.has_actions && !selectedJourney.actions_approved
              ? 'Review and acknowledge the journey actions to enable Start scan.'
              : '';
    const { start, stop } = usePoll(
        3000,
        { only: ['scans', 'propertyPagination'] },
        { autoStart: false },
    );
    useEffect(() => {
        if (hasActiveScans && !filtersPending) {
            start();
            return () => stop();
        }
    }, [hasActiveScans, filtersPending, start, stop]);

    async function loadJourneys(propertyId: string) {
        const requestId = ++journeyRequest.current;
        setJourneys([]);
        setJourneyLoadState('loading');
        try {
            const response = await fetch(
                `/api/properties/${propertyId}/journeys`,
                {
                    headers: { 'X-Requested-With': 'XMLHttpRequest' },
                },
            );
            if (!response.ok) {
                throw new Error('Could not load journeys.');
            }
            const result: JourneySummary[] = await response.json();
            if (requestId === journeyRequest.current) {
                setJourneys(result);
                setJourneyLoadState('idle');
            }
        } catch {
            if (requestId === journeyRequest.current) {
                setJourneyLoadState('error');
            }
        }
    }

    function onPropertyChange(propertyId: string) {
        const selectedProperty = properties.find(
            (property) => String(property.id) === propertyId,
        );
        setData({
            ...data,
            property_id: propertyId,
            scan_journey_id: '',
            journey_fingerprint: '',
            actions_acknowledged: false,
            scan_config: {
                max_pages: String(selectedProperty?.max_pages ?? 50),
                discover_sitemap: selectedProperty?.discover_sitemap ?? true,
            },
        });
        clearErrors(
            'property_id',
            'scan_config.max_pages',
            'target_url',
            'scan_journey_id',
            'actions_acknowledged',
        );
        journeyRequest.current++;
        setJourneys([]);
        setJourneyLoadState('idle');
        if (propertyId && scanMode === 'journey') {
            void loadJourneys(propertyId);
        }
    }

    function onScanModeChange(mode: 'full' | 'single' | 'journey') {
        setScanMode(mode);
        setData({
            ...data,
            target_url: '',
            scan_journey_id: '',
            journey_fingerprint: '',
            actions_acknowledged: false,
        });
        clearErrors(
            'target_url',
            'scan_journey_id',
            'actions_acknowledged',
            'scan_config.max_pages',
        );
        journeyRequest.current++;
        setJourneys([]);
        setJourneyLoadState('idle');
        if (mode === 'journey' && data.property_id) {
            void loadJourneys(data.property_id);
        }
    }

    function onJourneyChange(id: string) {
        const journey = journeys.find((item) => String(item.id) === id);
        setData({
            ...data,
            scan_journey_id: id,
            journey_fingerprint: journey?.fingerprint ?? '',
            actions_acknowledged: false,
        });
        clearErrors('scan_journey_id', 'actions_acknowledged');
    }

    function submit(e: React.FormEvent) {
        e.preventDefault();
        transform((values) => ({
            property_id: values.property_id,
            ...(scanMode === 'full' ? { scan_config: values.scan_config } : {}),
            ...(scanMode === 'single' && values.target_url
                ? { target_url: values.target_url }
                : {}),
            ...(scanMode === 'journey' && values.scan_journey_id
                ? {
                      scan_journey_id: values.scan_journey_id,
                      journey_fingerprint: values.journey_fingerprint,
                      actions_acknowledged: values.actions_acknowledged,
                  }
                : {}),
        }));
        post(ScanController.store().url, {
            onError: () => setErrorAttempt((attempt) => attempt + 1),
        });
    }

    function deleteScan(scan: Scan) {
        if (
            !confirm(
                `Delete the scan for "${scan.property?.name ?? `Scan #${scan.id}`}"? This cannot be undone.`,
            )
        ) {
            return;
        }
        router.delete(ScanController.destroy(scan.id).url);
    }

    async function openOverview(scan: Scan) {
        setOverview({
            open: true,
            scanId: scan.id,
            scanName: scan.property?.name ?? `Scan #${scan.id}`,
            loading: true,
        });

        const res = await fetch(`/api/scans/${scan.id}/overview`, {
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
        });
        const json = await res.json();

        setOverview((current) =>
            current.open && current.scanId === scan.id
                ? {
                      open: true,
                      scanId: scan.id,
                      scanName: scan.property?.name ?? `Scan #${scan.id}`,
                      loading: false,
                      severityBreakdown: json.severityBreakdown,
                      lighthouseAverages: json.lighthouseAverages,
                      pdfStats: json.pdfStats,
                      screenReaderViolations: json.screenReaderViolations,
                  }
                : current,
        );
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Scans" />

            <div className="flex flex-col gap-6 p-6">
                {/* Page header */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="mb-4 text-2xl font-bold">Scans</h1>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="button"
                            className="cursor-pointer"
                            onClick={(event) => {
                                rememberOpener(event.currentTarget);
                                setScanDialogOpen(true);
                            }}
                        >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                            Run Scan
                        </Button>
                        <Button variant="outline" size="sm" asChild>
                            <Link href="/journeys">Manage Journeys</Link>
                        </Button>
                        <Button
                            className="cursor-pointer"
                            variant="outline"
                            size="sm"
                            onClick={(event) => {
                                rememberOpener(event.currentTarget);
                                openScheduleDialog();
                            }}
                        >
                            Schedule Scan
                        </Button>
                    </div>
                </div>

                <Dialog open={scanDialogOpen} onOpenChange={setScanDialogOpen}>
                    <DialogContent
                        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl"
                        onCloseAutoFocus={restoreFocus}
                    >
                        <DialogHeader>
                            <DialogTitle>Run a new scan</DialogTitle>
                        </DialogHeader>

                        <form
                            ref={formRef}
                            onSubmit={submit}
                            className="flex flex-wrap items-end gap-4"
                        >
                            <div className="flex flex-col gap-1.5">
                                <Label htmlFor="property_id">
                                    Property (required)
                                </Label>
                                <Select
                                    value={data.property_id}
                                    onValueChange={onPropertyChange}
                                    required
                                >
                                    <SelectTrigger
                                        id="property_id"
                                        className="w-64 max-w-full cursor-pointer"
                                        aria-invalid={!!errors.property_id}
                                        aria-describedby={
                                            errors.property_id
                                                ? 'property-error'
                                                : undefined
                                        }
                                    >
                                        <SelectValue placeholder="Select a property…" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {properties.map((p) => (
                                            <SelectItem
                                                key={p.id}
                                                value={String(p.id)}
                                                className="cursor-pointer"
                                            >
                                                {p.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError
                                    id="property-error"
                                    message={errors.property_id}
                                />
                            </div>

                            <fieldset className="gap-1.5">
                                <legend className="text-sm font-medium">
                                    Scan mode
                                </legend>
                                <div className="flex items-center gap-4">
                                    {(
                                        ['full', 'single', 'journey'] as const
                                    ).map((mode) => (
                                        <label
                                            key={mode}
                                            className="flex cursor-pointer items-center gap-1.5 text-sm"
                                        >
                                            <input
                                                type="radio"
                                                name="scan_mode"
                                                value={mode}
                                                checked={scanMode === mode}
                                                onChange={() =>
                                                    onScanModeChange(mode)
                                                }
                                                className="cursor-pointer accent-primary"
                                            />
                                            {mode === 'full'
                                                ? 'Full site'
                                                : mode === 'single'
                                                  ? 'Single page'
                                                  : 'User journey'}
                                        </label>
                                    ))}
                                </div>
                            </fieldset>

                            {scanMode === 'full' && (
                                <>
                                    <div className="flex flex-col gap-1.5">
                                        <Label htmlFor="scan_config.max_pages">
                                            Maximum pages (required)
                                        </Label>
                                        <Input
                                            id="scan_config.max_pages"
                                            name="scan_config[max_pages]"
                                            type="number"
                                            min={1}
                                            max={500}
                                            step={1}
                                            value={data.scan_config.max_pages}
                                            onChange={(event) => {
                                                setData(
                                                    'scan_config.max_pages',
                                                    event.target.value,
                                                );
                                                clearErrors(
                                                    'scan_config.max_pages',
                                                );
                                            }}
                                            className="w-40 max-w-full"
                                            required
                                            aria-invalid={
                                                !!errors[
                                                    'scan_config.max_pages'
                                                ]
                                            }
                                            aria-describedby={
                                                errors['scan_config.max_pages']
                                                    ? 'scan-max-pages-help scan-max-pages-error'
                                                    : 'scan-max-pages-help'
                                            }
                                        />
                                        <p
                                            id="scan-max-pages-help"
                                            className="max-w-64 text-sm text-muted-foreground"
                                        >
                                            Choose 1–500 pages. The base page
                                            and discovered pages count toward
                                            this limit.
                                        </p>
                                        <InputError
                                            id="scan-max-pages-error"
                                            message={
                                                errors['scan_config.max_pages']
                                            }
                                        />
                                    </div>

                                    <div className="flex flex-col gap-1.5">
                                        <label
                                            htmlFor="discover_sitemap"
                                            className="flex min-h-6 cursor-pointer items-center gap-2 text-sm font-medium"
                                        >
                                            <input
                                                id="discover_sitemap"
                                                name="scan_config[discover_sitemap]"
                                                type="checkbox"
                                                checked={
                                                    data.scan_config
                                                        .discover_sitemap
                                                }
                                                onChange={(event) =>
                                                    setData(
                                                        'scan_config.discover_sitemap',
                                                        event.target.checked,
                                                    )
                                                }
                                                className="h-4 w-4 cursor-pointer accent-primary"
                                                aria-describedby="scan-sitemap-help"
                                            />
                                            Discover pages from sitemap.xml
                                        </label>
                                        <p
                                            id="scan-sitemap-help"
                                            className="text-sm text-muted-foreground"
                                        >
                                            Uses same-host sitemap URLs when
                                            available. The page limit still
                                            applies.
                                        </p>
                                    </div>
                                </>
                            )}

                            {scanMode === 'single' && (
                                <div className="flex flex-col gap-1.5">
                                    <Label htmlFor="target_url">
                                        Page URL (required)
                                    </Label>
                                    <Input
                                        id="target_url"
                                        type="url"
                                        placeholder="https://example.com/page"
                                        value={data.target_url}
                                        onChange={(e) => {
                                            setData(
                                                'target_url',
                                                e.target.value,
                                            );
                                            clearErrors('target_url');
                                        }}
                                        className="w-80 max-w-full"
                                        required
                                        aria-invalid={!!errors.target_url}
                                        aria-describedby={
                                            errors.target_url
                                                ? 'target-url-error'
                                                : undefined
                                        }
                                    />
                                    <InputError
                                        id="target-url-error"
                                        message={errors.target_url}
                                    />
                                </div>
                            )}

                            {scanMode === 'journey' && (
                                <div className="flex flex-col gap-1.5">
                                    <Label htmlFor="scan_journey_id">
                                        Journey (required)
                                    </Label>
                                    <Select
                                        value={data.scan_journey_id}
                                        onValueChange={onJourneyChange}
                                        required
                                        disabled={
                                            journeyLoadState === 'loading' ||
                                            !data.property_id
                                        }
                                    >
                                        <SelectTrigger
                                            id="scan_journey_id"
                                            className="w-64 max-w-full cursor-pointer"
                                            aria-invalid={
                                                !!errors.scan_journey_id
                                            }
                                            aria-describedby={
                                                errors.scan_journey_id
                                                    ? 'journey-error'
                                                    : undefined
                                            }
                                        >
                                            <SelectValue
                                                placeholder={
                                                    journeyLoadState ===
                                                    'loading'
                                                        ? 'Loading journeys…'
                                                        : journeys.length === 0
                                                          ? 'No journeys for this property'
                                                          : 'Select a journey…'
                                                }
                                            />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {journeys.map((j) => (
                                                <SelectItem
                                                    key={j.id}
                                                    value={String(j.id)}
                                                    className="cursor-pointer"
                                                >
                                                    {j.name}{' '}
                                                    <span className="text-muted-foreground">
                                                        ({j.steps_count} steps)
                                                    </span>
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <InputError
                                        id="journey-error"
                                        message={errors.scan_journey_id}
                                    />
                                    <p
                                        role="status"
                                        className="text-sm text-muted-foreground"
                                    >
                                        {journeyLoadState === 'loading'
                                            ? 'Loading journeys…'
                                            : ''}
                                    </p>
                                    {journeyLoadState === 'error' && (
                                        <div role="alert" className="text-sm">
                                            Could not load journeys.{' '}
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    void loadJourneys(
                                                        data.property_id,
                                                    )
                                                }
                                            >
                                                Retry
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            )}

                            {scanMode === 'journey' && selectedJourney && (
                                <div className="basis-full">
                                    <JourneyReview
                                        journey={selectedJourney}
                                        acknowledged={data.actions_acknowledged}
                                        onAcknowledgedChange={(value) =>
                                            setData(
                                                'actions_acknowledged',
                                                value,
                                            )
                                        }
                                        error={errors.actions_acknowledged}
                                    />
                                </div>
                            )}

                            {scanFormStatus && (
                                <p
                                    role="status"
                                    className="basis-full text-sm text-muted-foreground"
                                >
                                    {scanFormStatus}
                                </p>
                            )}

                            <div className="ml-auto flex gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setScanDialogOpen(false)}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    className="cursor-pointer"
                                    disabled={
                                        processing ||
                                        !data.property_id ||
                                        (scanMode === 'single' &&
                                            !data.target_url) ||
                                        (scanMode === 'journey' &&
                                            (!selectedJourney ||
                                                (selectedJourney.has_actions &&
                                                    !selectedJourney.actions_approved)))
                                    }
                                >
                                    {processing ? 'Starting…' : 'Start scan'}
                                </Button>
                            </div>
                        </form>
                    </DialogContent>
                </Dialog>

                {/* Scan list */}
                <div className="flex flex-wrap items-end gap-3">
                    <div className="space-y-1">
                        <Label htmlFor="scan-list-search">
                            Search properties
                        </Label>
                        <Input
                            id="scan-list-search"
                            ref={filterSearchRef}
                            type="search"
                            maxLength={255}
                            className="w-56 max-w-full"
                            placeholder="Search properties…"
                            value={scanSearch}
                            onChange={(event) =>
                                updateFilter('search', event.target.value)
                            }
                        />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="scan-list-property">Property</Label>
                        <Select
                            value={propertyFilter}
                            onValueChange={(value) =>
                                updateFilter('property', value)
                            }
                        >
                            <SelectTrigger
                                id="scan-list-property"
                                aria-label="Filter scans by property"
                                className="w-48 max-w-full"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    All properties
                                </SelectItem>
                                <SelectItem value="unknown">
                                    Unknown Property
                                </SelectItem>
                                {scanProperties.map((property) => (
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
                        <Label htmlFor="scan-list-status">Status</Label>
                        <Select
                            value={statusFilter}
                            onValueChange={(value) =>
                                updateFilter('status', value)
                            }
                        >
                            <SelectTrigger
                                id="scan-list-status"
                                aria-label="Filter scans by status"
                                className="w-40 max-w-full"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    All statuses
                                </SelectItem>
                                <SelectItem value="pending">Pending</SelectItem>
                                <SelectItem value="running">Running</SelectItem>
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
                                setActiveFilters({
                                    search: '',
                                    property: 'all',
                                    status: 'all',
                                });
                                filterSearchRef.current?.focus();
                            }}
                        >
                            Clear filters
                        </Button>
                    )}
                </div>
                <p role="status" className="text-sm text-muted-foreground">
                    {filterAnnouncement}
                </p>
                <p role="alert" className="text-sm text-destructive">
                    {filterError}
                </p>
                <p className="text-sm text-muted-foreground">
                    {propertyPagination.total}{' '}
                    {propertyPagination.total === 1 ? 'property' : 'properties'}{' '}
                    with matching scans. Properties are paginated
                    alphabetically; each property&apos;s matching scans stay
                    together, newest first.
                </p>
                {scanRows.length === 0 ? (
                    <div className="rounded border px-4 py-10 text-center text-sm text-muted-foreground">
                        {hasAppliedFilters
                            ? 'No scans match your filters.'
                            : 'No scans yet. Run one above.'}
                    </div>
                ) : (
                    <Accordion
                        type="multiple"
                        aria-busy={filtersPending}
                        value={
                            expandedGroups?.signature === accordionSignature
                                ? expandedGroups.values
                                : hasAppliedFilters
                                  ? propertyGroups.map((group) =>
                                        String(group.propertyId),
                                    )
                                  : firstGroupId !== undefined
                                    ? [String(firstGroupId)]
                                    : []
                        }
                        onValueChange={(values) =>
                            setExpandedGroups({
                                signature: accordionSignature,
                                values,
                            })
                        }
                        className="divide-y rounded border"
                    >
                        {propertyGroups.map((group) => (
                            <AccordionItem
                                key={String(group.propertyId)}
                                value={String(group.propertyId)}
                                className="px-4 py-2"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="min-w-0 flex-1">
                                        <AccordionTrigger className="cursor-pointer hover:no-underline">
                                            <div className="flex w-full items-center gap-3">
                                                <span className="font-medium">
                                                    {group.propertyName}
                                                </span>
                                                <Badge
                                                    variant="secondary"
                                                    className="mr-2 ml-auto"
                                                >
                                                    {group.scans.length}{' '}
                                                    {group.scans.length === 1
                                                        ? 'scan'
                                                        : 'scans'}
                                                </Badge>
                                            </div>
                                        </AccordionTrigger>
                                    </div>
                                    {group.propertyId !== null && (
                                        <a
                                            href={
                                                PropertyController.show(
                                                    group.propertyId,
                                                ).url
                                            }
                                            className="text-muted-foreground hover:text-primary"
                                            aria-label={`View ${group.propertyName} property`}
                                        >
                                            <ExternalLink
                                                className="h-3.5 w-3.5"
                                                aria-hidden="true"
                                            />
                                        </a>
                                    )}
                                </div>
                                <AccordionContent className="px-4 pb-4">
                                    <div
                                        role="region"
                                        aria-label={`Scans for ${group.propertyName}`}
                                        tabIndex={0}
                                        className="overflow-x-auto rounded border"
                                    >
                                        <table className="data-table w-full text-sm">
                                            <caption className="sr-only">
                                                Scans for {group.propertyName}
                                            </caption>
                                            <thead className="border-b bg-muted/50">
                                                <tr className="text-xs text-muted-foreground">
                                                    <th className="px-4 py-3 text-left font-medium">
                                                        Status
                                                    </th>
                                                    <th className="px-4 py-3 text-right font-medium">
                                                        Pages
                                                    </th>
                                                    <th className="px-4 py-3 text-right font-medium">
                                                        Violations
                                                    </th>
                                                    <th className="px-4 py-3 text-left font-medium">
                                                        Started
                                                    </th>
                                                    <th className="px-4 py-3">
                                                        <span className="sr-only">
                                                            Actions
                                                        </span>
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y">
                                                {group.scans.map((scan) => (
                                                    <tr
                                                        key={scan.id}
                                                        className="transition-colors hover:bg-muted/30"
                                                    >
                                                        <td className="px-4 py-3">
                                                            <div className="flex items-center gap-2">
                                                                <ScanStatusBadge
                                                                    status={
                                                                        scan.status
                                                                    }
                                                                />
                                                                {scan.target_url && (
                                                                    <Badge
                                                                        variant="outline"
                                                                        className="text-xs"
                                                                    >
                                                                        Single
                                                                        page
                                                                    </Badge>
                                                                )}
                                                                {scan.scan_journey_id && (
                                                                    <Badge
                                                                        variant="outline"
                                                                        className="text-xs"
                                                                    >
                                                                        Journey
                                                                    </Badge>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3 text-right text-muted-foreground tabular-nums">
                                                            {(scan.status ===
                                                                'running' ||
                                                                scan.status ===
                                                                    'pending') &&
                                                            scan.pages_discovered !=
                                                                null &&
                                                            scan.pages_scanned !=
                                                                null ? (
                                                                <div className="space-y-1">
                                                                    <div className="text-xs">
                                                                        {
                                                                            scan.pages_scanned
                                                                        }
                                                                        /
                                                                        {
                                                                            scan.pages_discovered
                                                                        }
                                                                        <span className="ml-1 font-medium text-primary">
                                                                            {Math.round(
                                                                                (scan.pages_scanned /
                                                                                    scan.pages_discovered) *
                                                                                    100,
                                                                            )}
                                                                            %
                                                                        </span>
                                                                    </div>
                                                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                                                        <div
                                                                            className="h-full rounded-full bg-primary transition-all"
                                                                            style={{
                                                                                width: `${Math.round((scan.pages_scanned / scan.pages_discovered) * 100)}%`,
                                                                            }}
                                                                        />
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                (scan.pages_scanned ??
                                                                '—')
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-right text-muted-foreground tabular-nums">
                                                            {scan.total_violations ??
                                                                '—'}
                                                        </td>
                                                        <td className="px-4 py-3 text-muted-foreground">
                                                            {new Date(
                                                                scan.created_at,
                                                            ).toLocaleString()}
                                                        </td>
                                                        <td className="px-4 py-3 text-right">
                                                            <div className="flex items-center justify-end gap-3">
                                                                <button
                                                                    onClick={(
                                                                        event,
                                                                    ) => {
                                                                        rememberOpener(
                                                                            event.currentTarget,
                                                                        );
                                                                        openOverview(
                                                                            scan,
                                                                        );
                                                                    }}
                                                                    className="cursor-pointer text-sm text-primary hover:underline"
                                                                >
                                                                    Overview
                                                                </button>
                                                                <Link
                                                                    href={
                                                                        ScanController.show(
                                                                            scan.id,
                                                                        ).url
                                                                    }
                                                                    className="cursor-pointer text-sm text-primary hover:underline"
                                                                >
                                                                    View
                                                                </Link>
                                                                {scan.canDelete &&
                                                                    scan.status !==
                                                                        'pending' &&
                                                                    scan.status !==
                                                                        'running' && (
                                                                        <button
                                                                            onClick={() =>
                                                                                deleteScan(
                                                                                    scan,
                                                                                )
                                                                            }
                                                                            className="cursor-pointer text-muted-foreground hover:text-destructive"
                                                                            aria-label="Delete Scan"
                                                                        >
                                                                            <Trash2 className="h-4 w-4" />
                                                                        </button>
                                                                    )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </AccordionContent>
                            </AccordionItem>
                        ))}
                    </Accordion>
                )}
                {propertyPagination.last_page > 1 && (
                    <nav
                        aria-label="Scan properties pagination"
                        className="flex items-center justify-between gap-3"
                    >
                        {propertyPagination.prev_page_url ? (
                            <Button variant="outline" asChild>
                                <Link href={propertyPagination.prev_page_url}>
                                    Previous
                                </Link>
                            </Button>
                        ) : (
                            <span />
                        )}
                        <span className="text-sm text-muted-foreground">
                            Property page {propertyPagination.current_page} of{' '}
                            {propertyPagination.last_page}
                        </span>
                        {propertyPagination.next_page_url ? (
                            <Button variant="outline" asChild>
                                <Link href={propertyPagination.next_page_url}>
                                    Next
                                </Link>
                            </Button>
                        ) : (
                            <span />
                        )}
                    </nav>
                )}
            </div>

            {/* Overview Dialog */}
            <Dialog
                open={overview.open}
                onOpenChange={(open) => {
                    if (!open) setOverview({ open: false });
                }}
            >
                <DialogContent
                    className="max-w-2xl sm:max-w-2xl"
                    onCloseAutoFocus={restoreFocus}
                >
                    <DialogHeader>
                        <DialogTitle>
                            Overview — {overview.open ? overview.scanName : ''}
                        </DialogTitle>
                    </DialogHeader>

                    {overview.open && overview.loading && (
                        <div className="flex items-center justify-center py-10">
                            <Spinner className="h-6 w-6" />
                        </div>
                    )}

                    {overview.open && !overview.loading && (
                        <div className="flex flex-col gap-6">
                            {/* Lighthouse Averages */}
                            <div>
                                <h3 className="mb-3 text-sm font-semibold">
                                    Lighthouse Averages
                                </h3>
                                {overview.lighthouseAverages ? (
                                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                                        <OverviewBarCard
                                            label="Performance"
                                            score={
                                                overview.lighthouseAverages
                                                    .performance
                                            }
                                        />
                                        <OverviewBarCard
                                            label="Accessibility"
                                            score={
                                                overview.lighthouseAverages
                                                    .accessibility
                                            }
                                        />
                                        <OverviewBarCard
                                            label="Best Practices"
                                            score={
                                                overview.lighthouseAverages
                                                    .best_practices
                                            }
                                        />
                                        <OverviewBarCard
                                            label="SEO"
                                            score={
                                                overview.lighthouseAverages.seo
                                            }
                                        />
                                    </div>
                                ) : (
                                    <p className="text-sm">
                                        No Lighthouse data available.
                                    </p>
                                )}
                            </div>

                            {/* WCAG Violations by Severity */}
                            <div>
                                <h3 className="mb-3 text-sm font-semibold">
                                    WCAG Violations by Severity
                                </h3>
                                {overview.severityBreakdown.length > 0 ? (
                                    <div className="space-y-2">
                                        {overview.severityBreakdown.map(
                                            (row) => {
                                                const total =
                                                    overview.severityBreakdown.reduce(
                                                        (s, r) => s + r.count,
                                                        0,
                                                    );
                                                const pct =
                                                    total > 0
                                                        ? Math.round(
                                                              (row.count /
                                                                  total) *
                                                                  100,
                                                          )
                                                        : 0;
                                                return (
                                                    <div key={row.severity}>
                                                        <div className="mb-1 flex justify-between text-xs">
                                                            <span className="capitalize">
                                                                {row.severity}
                                                            </span>
                                                            <span className="text-muted-foreground tabular-nums">
                                                                {row.count} (
                                                                {pct}%)
                                                            </span>
                                                        </div>
                                                        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                                                            <div
                                                                className={`h-2 rounded-full ${SEVERITY_COLOURS[row.severity]}`}
                                                                style={{
                                                                    width: `${pct}%`,
                                                                }}
                                                            />
                                                        </div>
                                                    </div>
                                                );
                                            },
                                        )}
                                    </div>
                                ) : (
                                    <p className="text-sm">
                                        No violation data available.
                                    </p>
                                )}
                            </div>

                            {/* PDF & Screen Reader Stats */}
                            <div>
                                <h3 className="mb-3 text-sm font-semibold">
                                    Additional checks
                                </h3>
                                <div className="grid grid-cols-3 gap-3">
                                    <div className="rounded border bg-card p-4">
                                        <p className="text-xs text-muted-foreground">
                                            PDFs found
                                        </p>
                                        <p className="mt-1 text-2xl font-semibold tabular-nums">
                                            {overview.pdfStats.total}
                                        </p>
                                    </div>
                                    <div className="rounded border bg-card p-4">
                                        <p className="text-xs text-muted-foreground">
                                            PDF violations
                                        </p>
                                        <p className="mt-1 text-2xl font-semibold tabular-nums">
                                            {overview.pdfStats.violations}
                                        </p>
                                    </div>
                                    <div className="rounded border bg-card p-4">
                                        <p className="text-xs text-muted-foreground">
                                            Screen reader violations
                                        </p>
                                        <p className="mt-1 text-2xl font-semibold tabular-nums">
                                            {overview.screenReaderViolations}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {/* Schedule scan dialog */}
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

                    <p role="status" className="text-sm">
                        {scheduleSaved ? 'Schedule saved successfully.' : ''}
                    </p>
                    {scheduleSaved ? (
                        <div className="flex flex-col gap-4 pt-1">
                            <div className="flex justify-end">
                                <Button
                                    variant="outline"
                                    className="cursor-pointer"
                                    onClick={() => setScheduleOpen(false)}
                                >
                                    Close
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <ScheduledScanForm
                            properties={properties}
                            onSaved={() => setScheduleSaved(true)}
                            onCancel={() => setScheduleOpen(false)}
                        />
                    )}
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}

function OverviewBarCard({
    label,
    score,
}: {
    label: string;
    score: number | null;
}) {
    const pct = score !== null ? Math.max(0, Math.min(100, score)) : 0;

    const barColour =
        score === null
            ? 'bg-slate-300'
            : score >= 90
              ? 'bg-green-500'
              : score >= 50
                ? 'bg-orange-500'
                : 'bg-red-500';

    const textColour =
        score === null
            ? 'text-muted-foreground'
            : score >= 90
              ? 'text-green-600'
              : score >= 50
                ? 'text-orange-500'
                : 'text-red-600';

    return (
        <div className="flex flex-col gap-2 rounded border bg-card p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p
                className={`text-2xl leading-none font-bold tabular-nums ${textColour}`}
            >
                {score ?? '—'}
            </p>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                    className={`h-2 rounded-full transition-all ${barColour}`}
                    style={{ width: `${pct}%` }}
                />
            </div>
        </div>
    );
}
