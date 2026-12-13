import type { ChartOptions } from 'chart.js';
import { useEffect, useState } from 'react';
import { Bar, Line } from 'react-chartjs-2';

import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ChartDataTable } from './ChartDataTable';
import { historyDateScale } from './history-date-scale';

type Severity = 'critical' | 'high' | 'medium' | 'low';
type SeverityBreakdown = Record<Severity, number>;
type TrendPoint = {
    risk_index: number | null;
    risk_band: string | null;
    risk_index_unavailable_reason: string | null;
    raw_score: number | null;
    audited_page_count: number | null;
    audited_property_count: number | null;
    persistence_count: number | null;
    severity_breakdown: SeverityBreakdown | null;
    new_issues: number | null;
    resolved_issues: number | null;
    net_issue_delta_30d: number | null;
    snapshot_recorded: boolean;
};
type RiskIndexChange = {
    current_index: number;
    previous_index: number;
    change_points: number;
    change_percent: number | null;
    current_date: string;
    comparison_date: string;
    comparison_days: number;
} | null;
type SeriesPoint = {
    date: string;
    risk_score: number;
    open_issues: number;
    trend: TrendPoint;
};
type TrendsData = {
    series: SeriesPoint[];
    days: string[];
    generated_at: string;
    all_time: boolean;
    has_data: boolean;
    risk_index_change_30d?: RiskIndexChange;
    trend_definition?: {
        formula?: string;
    };
};
type Window = 7 | 30 | 90;
type View = 'index' | 'severity' | 'activity' | 'raw';

const WINDOWS: { label: string; value: Window }[] = [
    { label: '7d', value: 7 },
    { label: '30d', value: 30 },
    { label: '90d', value: 90 },
];

const VIEWS: { label: string; value: View }[] = [
    { label: 'Risk index', value: 'index' },
    { label: 'Severity', value: 'severity' },
    { label: 'New & resolved', value: 'activity' },
    { label: 'Raw score', value: 'raw' },
];

const SEVERITIES: Severity[] = ['critical', 'high', 'medium', 'low'];
const SEVERITY_COLORS: Record<Severity, string> = {
    critical: '#dc2626',
    high: '#ea580c',
    medium: '#ca8a04',
    low: '#2563eb',
};
const SEVERITY_LABELS: Record<Severity, string> = {
    critical: 'Critical',
    high: 'High',
    medium: 'Medium',
    low: 'Low',
};

function unavailableLabel(point: TrendPoint): string {
    if (!point.snapshot_recorded) return 'No snapshot';

    return (
        {
            no_audited_pages: 'Unavailable: no audited pages',
            unknown_status_history: 'Unavailable: status history incomplete',
        }[point.risk_index_unavailable_reason ?? ''] ??
        'Unavailable: historical snapshot not rebuilt'
    );
}

function changeLabel(change: RiskIndexChange | undefined): string {
    if (change === undefined || change === null) {
        return 'Not enough snapshot history for a comparison at least 30 days apart.';
    }

    const direction =
        change.change_points < 0
            ? 'down'
            : change.change_points > 0
              ? 'up'
              : 'unchanged';
    const percent =
        change.change_percent === null
            ? ''
            : ` (${Math.abs(change.change_percent)}%)`;

    return `${direction} ${Math.abs(change.change_points)} points${percent} since ${change.comparison_date} (${change.comparison_days} days earlier).`;
}

export function PropertyRiskTrendsChart({
    propertyId,
}: {
    propertyId: number;
}) {
    const [window, setWindow] = useState<Window>(30);
    const [view, setView] = useState<View>('index');
    const [data, setData] = useState<TrendsData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const controller = new AbortController();

        fetch(`/api/properties/${propertyId}/risk-trends?days=${window}`, {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
        })
            .then((res) => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.json() as Promise<TrendsData>;
            })
            .then((json) => {
                setData(json);
                setLoading(false);
            })
            .catch((err: unknown) => {
                if (err instanceof Error && err.name !== 'AbortError') {
                    setError('Failed to load property risk trends.');
                    setLoading(false);
                }
            });

        return () => controller.abort();
    }, [propertyId, window]);

    const noData = !loading && !error && (!data || data.has_data === false);
    const series = data?.series ?? [];
    const dates = series.map((point) => point.date);
    const labels = dates.map((date) =>
        new Date(date + 'T00:00:00').toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            ...(data?.all_time && { year: 'numeric' }),
        }),
    );
    const allTimeSuffix = data?.all_time ? ' — all available history' : '';
    const captions: Record<View, string> = {
        index: `Property risk index${allTimeSuffix}`,
        severity: `Property issue severity breakdown${allTimeSuffix}`,
        activity: `Property new and resolved issues${allTimeSuffix}`,
        raw: `Property raw weighted risk score${allTimeSuffix}`,
    };
    const chartCaption = captions[view];
    const isBarChart = view === 'severity';
    const chartData =
        view === 'index'
            ? {
                  labels,
                  datasets: [
                      {
                          label: 'Risk index',
                          data: data?.all_time
                              ? series.map((point) => ({
                                    x: new Date(
                                        point.date + 'T00:00:00',
                                    ).getTime(),
                                    y: point.trend.risk_index,
                                }))
                              : series.map((point) => point.trend.risk_index),
                          borderColor: '#7c3aed',
                          backgroundColor: 'rgba(124,58,237,0.08)',
                          fill: true,
                          tension: 0.3,
                          pointRadius: 3,
                          pointBackgroundColor: '#7c3aed',
                          pointBorderColor: 'white',
                          pointBorderWidth: 2,
                      },
                  ],
              }
            : view === 'severity'
              ? {
                    labels,
                    datasets: SEVERITIES.map((severity) => ({
                        label: SEVERITY_LABELS[severity],
                        data: series.map(
                            (point) =>
                                point.trend.severity_breakdown?.[severity] ??
                                null,
                        ),
                        backgroundColor: SEVERITY_COLORS[severity],
                        stack: 'severity',
                    })),
                }
              : view === 'activity'
                ? {
                      labels,
                      datasets: [
                          {
                              label: 'New issues',
                              data: data?.all_time
                                  ? series.map((point) => ({
                                        x: new Date(
                                            point.date + 'T00:00:00',
                                        ).getTime(),
                                        y: point.trend.new_issues,
                                    }))
                                  : series.map(
                                        (point) => point.trend.new_issues,
                                    ),
                              borderColor: '#2563eb',
                              backgroundColor: 'transparent',
                              tension: 0.3,
                              pointRadius: 3,
                          },
                          {
                              label: 'Resolved issues',
                              data: data?.all_time
                                  ? series.map((point) => ({
                                        x: new Date(
                                            point.date + 'T00:00:00',
                                        ).getTime(),
                                        y: point.trend.resolved_issues,
                                    }))
                                  : series.map(
                                        (point) => point.trend.resolved_issues,
                                    ),
                              borderColor: '#16a34a',
                              backgroundColor: 'transparent',
                              tension: 0.3,
                              pointRadius: 3,
                          },
                      ],
                  }
                : {
                      labels,
                      datasets: [
                          {
                              label: 'Raw weighted score',
                              data: data?.all_time
                                  ? series.map((point) => ({
                                        x: new Date(
                                            point.date + 'T00:00:00',
                                        ).getTime(),
                                        y:
                                            point.trend.raw_score !== null &&
                                            point.trend.raw_score > 0
                                                ? point.trend.raw_score
                                                : null,
                                    }))
                                  : series.map((point) =>
                                        point.trend.raw_score !== null &&
                                        point.trend.raw_score > 0
                                            ? point.trend.raw_score
                                            : null,
                                    ),
                              borderColor: '#7c3aed',
                              backgroundColor: 'rgba(124,58,237,0.08)',
                              fill: true,
                              tension: 0.3,
                              pointRadius: 3,
                          },
                      ],
                  };

    const options: ChartOptions<'line'> = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                display: view === 'activity',
                position: 'bottom',
            },
            tooltip: {
                callbacks: {
                    ...(data?.all_time &&
                        !isBarChart && {
                            title: (items) => dates[items[0]?.dataIndex] ?? '',
                        }),
                    label: (item) => {
                        const point = series[item.dataIndex];

                        if (view === 'index') {
                            return [
                                `Risk index: ${point.trend.risk_index ?? unavailableLabel(point.trend)}`,
                                `Band: ${point.trend.risk_band ?? unavailableLabel(point.trend)}`,
                                `Audited pages in coverage inventory: ${point.trend.audited_page_count ?? unavailableLabel(point.trend)}`,
                                `Distinct linked scans (persistence; not in index): ${point.trend.persistence_count ?? unavailableLabel(point.trend)}`,
                            ];
                        }

                        if (view === 'severity') {
                            return `${item.dataset.label}: ${item.formattedValue} distinct issues`;
                        }

                        if (view === 'activity') {
                            return `${item.dataset.label}: ${item.formattedValue}`;
                        }

                        return `Raw weighted score: ${point.trend.raw_score ?? 'Unavailable'}`;
                    },
                },
            },
        },
        scales: {
            x: {
                ...(data?.all_time &&
                    !isBarChart &&
                    historyDateScale(
                        dates.map((date) =>
                            new Date(date + 'T00:00:00').getTime(),
                        ),
                    )),
                ...(isBarChart && { stacked: true }),
                grid: { display: false },
            },
            y: {
                ...(view === 'index' && { min: 0, max: 100 }),
                ...(view === 'raw' && {
                    type: 'logarithmic' as const,
                    min: 1,
                }),
                ...(view === 'severity' && { stacked: true, min: 0 }),
                ...(view === 'activity' && { min: 0 }),
                ticks: { color: 'var(--muted-foreground)' as string },
                grid: { color: 'rgba(0,0,0,0.06)' },
                title: {
                    display: view === 'index' || view === 'raw',
                    text:
                        view === 'index'
                            ? 'Risk index (0–100)'
                            : 'Raw weighted score (log scale)',
                },
            },
        },
    };

    const tableRows =
        view === 'index'
            ? series.map((point) => ({
                  key: point.date,
                  cells: [
                      point.date,
                      point.trend.risk_index ?? unavailableLabel(point.trend),
                      point.trend.risk_band ?? unavailableLabel(point.trend),
                      point.trend.audited_page_count ??
                          unavailableLabel(point.trend),
                      point.trend.persistence_count ??
                          unavailableLabel(point.trend),
                  ],
              }))
            : view === 'severity'
              ? series.map((point) => ({
                    key: point.date,
                    cells: [
                        point.date,
                        ...SEVERITIES.map(
                            (severity) =>
                                point.trend.severity_breakdown?.[severity] ??
                                'Unavailable',
                        ),
                        point.trend.severity_breakdown
                            ? SEVERITIES.reduce(
                                  (total, severity) =>
                                      total +
                                      point.trend.severity_breakdown![severity],
                                  0,
                              )
                            : 'Unavailable',
                    ],
                }))
              : view === 'activity'
                ? series.map((point) => ({
                      key: point.date,
                      cells: [
                          point.date,
                          point.trend.new_issues ?? 'Unavailable',
                          point.trend.resolved_issues ?? 'Unavailable',
                          point.trend.net_issue_delta_30d ?? 'Unavailable',
                      ],
                  }))
                : series.map((point) => ({
                      key: point.date,
                      cells: [
                          point.date,
                          point.trend.raw_score ??
                              unavailableLabel(point.trend),
                          point.trend.raw_score === null
                              ? unavailableLabel(point.trend)
                              : point.trend.raw_score === 0
                                ? 'Excluded: zero'
                                : 'Included',
                      ],
                  }));
    const tableColumns =
        view === 'index'
            ? [
                  'Date',
                  'Risk index',
                  'Risk band',
                  'Audited pages in coverage inventory',
                  'Distinct linked scans (persistence; not in index)',
              ]
            : view === 'severity'
              ? [
                    'Date',
                    'Critical issues',
                    'High issues',
                    'Medium issues',
                    'Low issues',
                    'Total distinct issues',
                ]
              : view === 'activity'
                ? [
                      'Date',
                      'New issues',
                      'Resolved issues',
                      'Net change over 30 days',
                  ]
                : ['Date', 'Raw weighted score', 'Plot status'];

    return (
        <div className="flex flex-col gap-2">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
                <ToggleGroup
                    type="single"
                    value={view}
                    onValueChange={(value) => {
                        if (value) setView(value as View);
                    }}
                    variant="outline"
                    size="sm"
                    aria-label="Property risk trend visualization"
                >
                    {VIEWS.map((option) => (
                        <ToggleGroupItem
                            key={option.value}
                            value={option.value}
                            aria-label={option.label}
                            className="data-[state=on]:font-semibold data-[state=on]:ring-2 data-[state=on]:ring-foreground"
                        >
                            {option.label}
                        </ToggleGroupItem>
                    ))}
                </ToggleGroup>
                <ToggleGroup
                    type="single"
                    value={String(window)}
                    onValueChange={(value) => {
                        if (value) {
                            setLoading(true);
                            setError(null);
                            setWindow(Number(value) as Window);
                        }
                    }}
                    variant="outline"
                    size="sm"
                    aria-label="Property risk trend timeframe"
                >
                    {WINDOWS.map((option) => (
                        <ToggleGroupItem
                            key={option.value}
                            value={String(option.value)}
                            aria-label={`Last ${option.value} days`}
                            className="data-[state=on]:font-semibold data-[state=on]:ring-2 data-[state=on]:ring-foreground"
                        >
                            {option.label}
                        </ToggleGroupItem>
                    ))}
                </ToggleGroup>
            </div>

            {loading && (
                <div role="status" aria-live="polite">
                    <span className="sr-only">
                        Loading property risk trends
                    </span>
                    <Skeleton className="h-full w-full rounded" />
                </div>
            )}
            {error && (
                <p className="text-sm text-destructive" role="alert">
                    {error}
                </p>
            )}
            {noData && <p className="text-sm">No risk trend data yet.</p>}
            {!loading && !error && data?.all_time && (
                <p className="text-sm">
                    No data in the last {window} days. Showing all available
                    history.
                </p>
            )}
            {!loading && !error && data && (
                <p className="sr-only" role="status" aria-live="polite">
                    Showing {chartCaption} for the last {window} days.
                </p>
            )}
            {!loading && !error && view === 'index' && data && (
                <p className="text-sm text-muted-foreground">
                    {data.trend_definition?.formula ??
                        'Index is based on severity-weighted points per distinct audited page.'}{' '}
                    Severity points: Critical 4, High 3, Medium 2, Low 1. Age
                    calendar-day multipliers: 0–30 days 1, 31–60 days 1.25,
                    61–90 days 1.5, over 90 days 2. WCAG multipliers: A 1.5, AA
                    1.25, AAA 1. Bands: Low 0–24, Moderate 25–49, High 50–74,
                    Critical 75–100. Coverage is the distinct page URLs audited
                    in any completed scan; only issues on those pages are
                    included. An index is unavailable when the page denominator
                    or historical status is unknown. Missing or unknown WCAG
                    criteria use a neutral multiplier. Historical snapshots
                    remain unavailable until explicitly rebuilt. Distinct linked
                    scan persistence is shown separately and is not included in
                    the index. This index is a prioritization aid, not a
                    compliance determination.
                </p>
            )}
            {!loading && !error && view === 'index' && data && (
                <p className="text-sm text-muted-foreground">
                    Risk index change: {changeLabel(data.risk_index_change_30d)}
                </p>
            )}
            {!loading && !error && view === 'raw' && (
                <p className="text-sm text-muted-foreground">
                    Raw weighted scores count each active issue once and use a
                    logarithmic axis. Persistence is separate. Zero values are
                    excluded from the plot and retained in this table.
                </p>
            )}

            {!loading && !error && data && !noData && (
                <>
                    <div className="h-40">
                        {isBarChart ? (
                            <Bar
                                data={chartData}
                                options={options as ChartOptions<'bar'>}
                                aria-label={`${chartCaption} – stacked bar chart`}
                                role="img"
                            />
                        ) : (
                            <Line
                                data={chartData}
                                options={options}
                                aria-label={`${chartCaption} – line chart`}
                                role="img"
                                style={{ height: '100%' }}
                            />
                        )}
                    </div>
                    {view === 'severity' && (
                        <ul
                            className="flex flex-wrap gap-x-5 gap-y-2 text-sm"
                            aria-label="Issue severity legend"
                        >
                            {SEVERITIES.map((severity) => (
                                <li
                                    key={severity}
                                    className="flex items-center gap-2"
                                >
                                    <span
                                        aria-hidden="true"
                                        className="inline-block h-3 w-3 rounded-sm"
                                        style={{
                                            backgroundColor:
                                                SEVERITY_COLORS[severity],
                                        }}
                                    />
                                    {SEVERITY_LABELS[severity]}
                                </li>
                            ))}
                        </ul>
                    )}
                    <ChartDataTable
                        caption={chartCaption}
                        columns={tableColumns}
                        rows={tableRows}
                    />
                </>
            )}
        </div>
    );
}
