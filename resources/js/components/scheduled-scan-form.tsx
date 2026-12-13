import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import JourneyReview from '@/components/journey-review';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import type { JourneySummary } from '@/types/journey';

export type ScheduledScanDetails = {
    id: number;
    type: 'once' | 'recurring';
    frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | null;
    scheduled_at: string | null;
    next_run_at: string | null;
    run_time: string | null;
    timezone: string | null;
    run_day_of_week: number | null;
    run_day_of_month: number | null;
    is_active: boolean;
    last_run_at: string | null;
    scan_journey_id: number | null;
    scan_config?: {
        max_pages?: number;
        discover_sitemap?: boolean;
    } | null;
    journey_missing: boolean;
    pause_reason: string | null;
    journey: { id: number; name: string } | null;
};

type ScanConfigDefaults = {
    max_pages?: number;
    discover_sitemap?: boolean;
};

type Props = {
    propertyId?: number;
    properties?: ({
        id: number;
        name: string;
    } & ScanConfigDefaults)[];
    defaultScanConfig?: ScanConfigDefaults | null;
    schedule?: ScheduledScanDetails;
    onSaved: (schedule: ScheduledScanDetails) => void;
    onCancel: () => void;
};

type JourneyOptions = {
    propertyId: string;
    status: 'idle' | 'loading' | 'ready' | 'error';
    journeys: JourneySummary[];
};

function localDateTime(value: string): string {
    const date = new Date(value);
    const pad = (part: number) => String(part).padStart(2, '0');

    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function ScheduledScanForm({
    propertyId: fixedPropertyId,
    properties = [],
    defaultScanConfig,
    schedule,
    onSaved,
    onCancel,
}: Props) {
    const id = useId();
    const errorRef = useRef<HTMLParagraphElement>(null);
    const journeyRequest = useRef(0);
    const [propertyId, setPropertyId] = useState(
        fixedPropertyId ? String(fixedPropertyId) : '',
    );
    const initialDefaults =
        defaultScanConfig ??
        properties.find(
            (property) => String(property.id) === String(fixedPropertyId),
        );
    const [maxPages, setMaxPages] = useState(
        String(
            schedule?.scan_config?.max_pages ??
                initialDefaults?.max_pages ??
                50,
        ),
    );
    const [discoverSitemap, setDiscoverSitemap] = useState(
        schedule?.scan_config?.discover_sitemap ??
            initialDefaults?.discover_sitemap ??
            true,
    );
    const [mode, setMode] = useState<'full' | 'journey' | ''>(
        schedule?.scan_journey_id
            ? 'journey'
            : schedule && !schedule.journey_missing
              ? 'full'
              : '',
    );
    const [journeyId, setJourneyId] = useState(
        schedule?.scan_journey_id ? String(schedule.scan_journey_id) : '',
    );
    const [options, setOptions] = useState<JourneyOptions>({
        propertyId: fixedPropertyId ? String(fixedPropertyId) : '',
        status: schedule?.scan_journey_id ? 'loading' : 'idle',
        journeys: [],
    });
    const [retry, setRetry] = useState(0);
    const [acknowledged, setAcknowledged] = useState(false);
    const [type, setType] = useState<'once' | 'recurring'>(
        schedule?.type ?? 'recurring',
    );
    const [frequency, setFrequency] = useState(schedule?.frequency ?? 'weekly');
    const [time, setTime] = useState(schedule?.run_time ?? '09:00');
    const [dayOfWeek, setDayOfWeek] = useState(
        String(schedule?.run_day_of_week ?? 1),
    );
    const [dayOfMonth, setDayOfMonth] = useState(
        String(schedule?.run_day_of_month ?? 1),
    );
    const [scheduledAt, setScheduledAt] = useState(
        schedule?.scheduled_at ? localDateTime(schedule.scheduled_at) : '',
    );
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const timezone =
        schedule?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    const selectedJourney =
        options.status === 'ready' && options.propertyId === propertyId
            ? options.journeys.find(
                  (journey) => String(journey.id) === journeyId,
              )
            : undefined;

    useEffect(() => {
        if (mode !== 'journey' || !propertyId) {
            return;
        }

        const controller = new AbortController();
        const request = ++journeyRequest.current;
        fetch(`/api/properties/${propertyId}/journeys`, {
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
            signal: controller.signal,
        })
            .then((response) => {
                if (!response.ok) {
                    throw new Error(
                        `Could not load journeys (HTTP ${response.status}).`,
                    );
                }
                return response.json() as Promise<JourneySummary[]>;
            })
            .then((journeys) => {
                if (
                    !controller.signal.aborted &&
                    request === journeyRequest.current
                ) {
                    setOptions((current) =>
                        current.propertyId === propertyId
                            ? { propertyId, status: 'ready', journeys }
                            : current,
                    );
                }
            })
            .catch(() => {
                if (
                    !controller.signal.aborted &&
                    request === journeyRequest.current
                ) {
                    setOptions((current) =>
                        current.propertyId === propertyId
                            ? { propertyId, status: 'error', journeys: [] }
                            : current,
                    );
                }
            });

        return () => controller.abort();
    }, [mode, propertyId, retry]);

    useLayoutEffect(() => {
        if (error) {
            errorRef.current?.focus();
        }
    }, [error]);

    function changeProperty(value: string) {
        const selectedProperty = properties.find(
            (property) => String(property.id) === value,
        );
        journeyRequest.current++;
        setPropertyId(value);
        setMaxPages(String(selectedProperty?.max_pages ?? 50));
        setDiscoverSitemap(selectedProperty?.discover_sitemap ?? true);
        setJourneyId('');
        setAcknowledged(false);
        setFieldErrors({});
        setOptions({
            propertyId: value,
            status: mode === 'journey' ? 'loading' : 'idle',
            journeys: [],
        });
        setError(null);
    }

    function changeMode(value: 'full' | 'journey') {
        journeyRequest.current++;
        setMode(value);
        setJourneyId('');
        setAcknowledged(false);
        setOptions({
            propertyId,
            status: value === 'journey' && propertyId ? 'loading' : 'idle',
            journeys: [],
        });
        setError(null);
        setFieldErrors({});
    }

    function clearFieldError(field: string) {
        setFieldErrors((current) => {
            const next = { ...current };
            delete next[field];

            return next;
        });
    }

    function retryJourneys() {
        journeyRequest.current++;
        setAcknowledged(false);
        setOptions({ propertyId, status: 'loading', journeys: [] });
        setRetry((current) => current + 1);
    }

    async function submit(event: React.FormEvent) {
        event.preventDefault();
        setError(null);
        setFieldErrors({});

        if (!propertyId) {
            setError('Choose a property.');
            return;
        }
        if (!mode) {
            setError('Choose whether to scan the full site or a journey.');
            return;
        }
        if (mode === 'journey' && !selectedJourney) {
            setError('Choose an available journey and review its steps.');
            return;
        }
        if (
            selectedJourney?.has_actions &&
            (!selectedJourney.actions_approved || !acknowledged)
        ) {
            setError(
                'Review and acknowledge the journey actions before saving.',
            );
            return;
        }

        const journey = mode === 'journey' ? selectedJourney : undefined;
        const body: Record<string, unknown> = {
            type,
            timezone,
            scan_journey_id: journey?.id ?? null,
            scan_config:
                mode === 'full'
                    ? {
                          max_pages: Number(maxPages),
                          discover_sitemap: discoverSitemap,
                      }
                    : null,
        };
        if (journey) {
            body.journey_fingerprint = journey.fingerprint;
            body.actions_acknowledged = acknowledged;
        }
        if (type === 'once') {
            const date = new Date(scheduledAt);
            if (Number.isNaN(date.getTime())) {
                setError('Choose a valid date and time.');
                return;
            }
            body.scheduled_at = date.toISOString();
        } else {
            body.frequency = frequency;
            body.run_time = time;
            if (frequency === 'weekly') {
                body.run_day_of_week = Number(dayOfWeek);
            }
            if (frequency === 'monthly' || frequency === 'quarterly') {
                body.run_day_of_month = Number(dayOfMonth);
            }
        }

        const csrf =
            document
                .querySelector('meta[name="csrf-token"]')
                ?.getAttribute('content') ?? '';
        const url = schedule
            ? `/api/properties/${propertyId}/scheduled-scan/${schedule.id}`
            : `/api/properties/${propertyId}/scheduled-scan`;

        setSubmitting(true);
        try {
            const response = await fetch(url, {
                method: schedule ? 'PUT' : 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-TOKEN': csrf,
                },
                body: JSON.stringify(body),
            });
            if (!response.ok) {
                const result: {
                    message?: string;
                    errors?: Record<string, string[]>;
                } | null = await response.json().catch(() => null);
                const pageLimitError =
                    result?.errors?.['scan_config.max_pages']?.[0];
                const sitemapError =
                    result?.errors?.['scan_config.discover_sitemap']?.[0];
                if (pageLimitError || sitemapError) {
                    setFieldErrors({
                        ...(pageLimitError
                            ? { 'scan_config.max_pages': pageLimitError }
                            : {}),
                        ...(sitemapError
                            ? { 'scan_config.discover_sitemap': sitemapError }
                            : {}),
                    });
                    setError(null);
                    requestAnimationFrame(() => {
                        document
                            .getElementById(
                                pageLimitError
                                    ? `${id}-max-pages`
                                    : `${id}-discover-sitemap`,
                            )
                            ?.focus();
                    });
                    return;
                }
                if (mode === 'journey' && result?.errors?.scan_journey_id) {
                    retryJourneys();
                }
                throw new Error(
                    result?.message ??
                        `Could not save schedule (HTTP ${response.status}).`,
                );
            }
            const result: { scheduledScan: ScheduledScanDetails } =
                await response.json();
            onSaved(result.scheduledScan);
        } catch (failure) {
            setError(
                failure instanceof Error
                    ? failure.message
                    : 'Could not save the schedule. Please try again.',
            );
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <form onSubmit={submit} className="flex flex-col gap-5 pt-1">
            {!fixedPropertyId && (
                <div className="grid gap-1.5">
                    <Label htmlFor={`${id}-property`}>
                        Property (required)
                    </Label>
                    <Select value={propertyId} onValueChange={changeProperty}>
                        <SelectTrigger
                            id={`${id}-property`}
                            className="border-neutral-600 dark:border-neutral-400"
                        >
                            <SelectValue placeholder="Select a property…" />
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
                </div>
            )}

            {!schedule && (
                <p className="text-sm">
                    Saving replaces any active schedule for this property.
                </p>
            )}
            {schedule && !schedule.is_active && (
                <p className="text-sm">
                    {schedule.pause_reason} Saving this schedule will resume it.
                </p>
            )}
            {schedule?.journey_missing && (
                <p className="text-sm">
                    The saved journey is unavailable. Choose a new journey or
                    explicitly select a full-site scan.
                </p>
            )}

            <fieldset className="grid gap-2">
                <legend className="text-sm font-medium">
                    What should be scanned? (required)
                </legend>
                <label className="flex items-center gap-2 text-sm">
                    <input
                        type="radio"
                        name={`${id}-mode`}
                        value="full"
                        checked={mode === 'full'}
                        onChange={() => changeMode('full')}
                        required
                        className="accent-primary"
                    />
                    Full site
                </label>
                <label className="flex items-center gap-2 text-sm">
                    <input
                        type="radio"
                        name={`${id}-mode`}
                        value="journey"
                        checked={mode === 'journey'}
                        onChange={() => changeMode('journey')}
                        required
                        className="accent-primary"
                    />
                    Saved journey
                </label>
            </fieldset>

            {mode !== 'journey' && propertyId && (
                <fieldset className="grid gap-3">
                    <legend className="text-sm font-medium">
                        Full-site scan options
                    </legend>
                    <p className="text-sm text-muted-foreground">
                        These settings apply when you select Full site.
                    </p>
                    <div className="grid gap-1.5">
                        <Label htmlFor={`${id}-max-pages`}>
                            Maximum pages (required)
                        </Label>
                        <Input
                            id={`${id}-max-pages`}
                            name="scan_config[max_pages]"
                            type="number"
                            min={1}
                            max={500}
                            step={1}
                            value={maxPages}
                            onChange={(event) => {
                                setMaxPages(event.target.value);
                                clearFieldError('scan_config.max_pages');
                            }}
                            required
                            aria-invalid={
                                fieldErrors['scan_config.max_pages']
                                    ? true
                                    : undefined
                            }
                            aria-describedby={
                                fieldErrors['scan_config.max_pages']
                                    ? `${id}-max-pages-help ${id}-max-pages-error`
                                    : `${id}-max-pages-help`
                            }
                        />
                        <p
                            id={`${id}-max-pages-help`}
                            className="text-sm text-muted-foreground"
                        >
                            Choose 1–500 pages. The base page and discovered
                            pages count toward this limit.
                        </p>
                        {fieldErrors['scan_config.max_pages'] && (
                            <p
                                id={`${id}-max-pages-error`}
                                className="text-sm text-destructive-foreground"
                            >
                                {fieldErrors['scan_config.max_pages']}
                            </p>
                        )}
                    </div>

                    <div className="grid gap-1.5">
                        <label
                            htmlFor={`${id}-discover-sitemap`}
                            className="flex min-h-6 cursor-pointer items-center gap-2 text-sm font-medium"
                        >
                            <input
                                id={`${id}-discover-sitemap`}
                                name="scan_config[discover_sitemap]"
                                type="checkbox"
                                checked={discoverSitemap}
                                onChange={(event) => {
                                    setDiscoverSitemap(event.target.checked);
                                    clearFieldError(
                                        'scan_config.discover_sitemap',
                                    );
                                }}
                                className="h-4 w-4 cursor-pointer accent-primary"
                                aria-invalid={
                                    fieldErrors['scan_config.discover_sitemap']
                                        ? true
                                        : undefined
                                }
                                aria-describedby={
                                    fieldErrors['scan_config.discover_sitemap']
                                        ? `${id}-sitemap-help ${id}-sitemap-error`
                                        : `${id}-sitemap-help`
                                }
                            />
                            Discover pages from sitemap.xml
                        </label>
                        <p
                            id={`${id}-sitemap-help`}
                            className="text-sm text-muted-foreground"
                        >
                            Uses same-host sitemap URLs when available. The page
                            limit still applies.
                        </p>
                        {fieldErrors['scan_config.discover_sitemap'] && (
                            <p
                                id={`${id}-sitemap-error`}
                                className="text-sm text-destructive-foreground"
                            >
                                {fieldErrors['scan_config.discover_sitemap']}
                            </p>
                        )}
                    </div>
                </fieldset>
            )}

            {mode === 'journey' && (
                <div className="grid gap-3">
                    {!propertyId && (
                        <p className="text-sm">
                            Choose a property to see its journeys.
                        </p>
                    )}
                    {propertyId && options.status === 'loading' && (
                        <p role="status" className="text-sm">
                            Loading journeys…
                        </p>
                    )}
                    {propertyId && options.status === 'error' && (
                        <div className="grid gap-2">
                            <p role="alert" className="text-sm">
                                Could not load journeys. Check your connection
                                and try again.
                            </p>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={retryJourneys}
                            >
                                Retry loading journeys
                            </Button>
                        </div>
                    )}
                    {propertyId && options.status === 'ready' && (
                        <>
                            {options.journeys.length === 0 ? (
                                <p className="text-sm">
                                    No journeys are available for this property.
                                </p>
                            ) : (
                                <div className="grid gap-1.5">
                                    <Label htmlFor={`${id}-journey`}>
                                        Journey (required)
                                    </Label>
                                    <Select
                                        value={journeyId}
                                        onValueChange={(value) => {
                                            setJourneyId(value);
                                            setAcknowledged(false);
                                            setError(null);
                                        }}
                                    >
                                        <SelectTrigger
                                            id={`${id}-journey`}
                                            className="border-neutral-600 dark:border-neutral-400"
                                        >
                                            <SelectValue placeholder="Select a journey…" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {options.journeys.map((journey) => (
                                                <SelectItem
                                                    key={journey.id}
                                                    value={String(journey.id)}
                                                >
                                                    {journey.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            )}
                            {journeyId && !selectedJourney && (
                                <p className="text-sm">
                                    The selected journey is no longer available.
                                    Choose another scan type or journey.
                                </p>
                            )}
                            {selectedJourney && (
                                <JourneyReview
                                    journey={selectedJourney}
                                    acknowledged={acknowledged}
                                    onAcknowledgedChange={setAcknowledged}
                                    recurring={type === 'recurring'}
                                />
                            )}
                        </>
                    )}
                </div>
            )}

            <fieldset className="grid gap-2">
                <legend className="text-sm font-medium">Schedule type</legend>
                <div className="flex flex-wrap gap-4">
                    {(['recurring', 'once'] as const).map((value) => (
                        <label
                            key={value}
                            className="flex items-center gap-2 text-sm"
                        >
                            <input
                                type="radio"
                                name={`${id}-type`}
                                value={value}
                                checked={type === value}
                                onChange={() => {
                                    setType(value);
                                    setAcknowledged(false);
                                }}
                                className="accent-primary"
                            />
                            {value === 'once' ? 'One-time' : 'Recurring'}
                        </label>
                    ))}
                </div>
            </fieldset>

            {type === 'recurring' ? (
                <div className="grid gap-4">
                    <div className="grid gap-1.5">
                        <Label htmlFor={`${id}-frequency`}>Frequency</Label>
                        <Select
                            value={frequency}
                            onValueChange={(value: typeof frequency) => {
                                setFrequency(value);
                                setAcknowledged(false);
                            }}
                        >
                            <SelectTrigger
                                id={`${id}-frequency`}
                                className="border-neutral-600 dark:border-neutral-400"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="daily">Daily</SelectItem>
                                <SelectItem value="weekly">Weekly</SelectItem>
                                <SelectItem value="monthly">Monthly</SelectItem>
                                <SelectItem value="quarterly">
                                    Quarterly
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    {frequency === 'weekly' && (
                        <div className="grid gap-1.5">
                            <Label htmlFor={`${id}-weekday`}>Day of week</Label>
                            <Select
                                value={dayOfWeek}
                                onValueChange={setDayOfWeek}
                            >
                                <SelectTrigger
                                    id={`${id}-weekday`}
                                    className="border-neutral-600 dark:border-neutral-400"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {[
                                        'Sunday',
                                        'Monday',
                                        'Tuesday',
                                        'Wednesday',
                                        'Thursday',
                                        'Friday',
                                        'Saturday',
                                    ].map((day, index) => (
                                        <SelectItem
                                            key={day}
                                            value={String(index)}
                                        >
                                            {day}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    {(frequency === 'monthly' || frequency === 'quarterly') && (
                        <div className="grid gap-1.5">
                            <Label htmlFor={`${id}-monthday`}>
                                Day of month
                                {frequency === 'quarterly'
                                    ? ' (per quarter)'
                                    : ''}
                            </Label>
                            <Select
                                value={dayOfMonth}
                                onValueChange={setDayOfMonth}
                            >
                                <SelectTrigger
                                    id={`${id}-monthday`}
                                    className="border-neutral-600 dark:border-neutral-400"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {Array.from({ length: 28 }, (_, index) => (
                                        <SelectItem
                                            key={index + 1}
                                            value={String(index + 1)}
                                        >
                                            {index + 1}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    <div className="grid gap-1.5">
                        <Label htmlFor={`${id}-time`}>Time (required)</Label>
                        <Input
                            id={`${id}-time`}
                            type="time"
                            value={time}
                            onChange={(event) => setTime(event.target.value)}
                            required
                            aria-describedby={`${id}-timezone`}
                            className="border-neutral-600 dark:border-neutral-400"
                        />
                        <p id={`${id}-timezone`} className="text-sm">
                            Time zone: {timezone}
                        </p>
                    </div>
                </div>
            ) : (
                <div className="grid gap-1.5">
                    <Label htmlFor={`${id}-scheduled-at`}>
                        Date and time (required)
                    </Label>
                    <Input
                        id={`${id}-scheduled-at`}
                        type="datetime-local"
                        value={scheduledAt}
                        onChange={(event) => setScheduledAt(event.target.value)}
                        required
                        aria-describedby={`${id}-local-time`}
                        className="border-neutral-600 dark:border-neutral-400"
                    />
                    <p id={`${id}-local-time`} className="text-sm">
                        Uses your browser's local time zone.
                    </p>
                </div>
            )}

            {error && (
                <p
                    ref={errorRef}
                    tabIndex={-1}
                    role="alert"
                    className="text-sm text-destructive-foreground"
                >
                    {error}
                </p>
            )}
            <div className="ml-auto flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={onCancel}>
                    Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                    {submitting ? 'Saving…' : 'Save schedule'}
                </Button>
            </div>
        </form>
    );
}
