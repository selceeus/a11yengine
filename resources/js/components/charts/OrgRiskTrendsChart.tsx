import type { ChartOptions } from 'chart.js';
import { useEffect, useMemo, useState } from 'react';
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
const EMPTY_ORGANIZATIONS: OrgSeries[] = [];
type SeriesPoint = {
    date: string;
    risk_score: number | null;
    open_issues: number | null;
    trend: TrendPoint;
};
type OrgSeries = {
    id: number;
    name: string;
    series: SeriesPoint[];
    risk_index_change_30d?: RiskIndexChange;
};
type TrendsData = {
    organizations: OrgSeries[];
    days: string[];
    generated_at: string;
    all_time: boolean;
    trend_definition?: {
        formula?: string;
        persistence_definition?: string;
        bands?: { name: string; min: number; max: number }[];
    };
    risk_index_change_30d?: RiskIndexChange;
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

const SERIES_COLORS = [
    '#005a9c',
    '#c44e00',
    '#006d2c',
    '#8c2d6b',
    '#4e4e4e',
    '#174ea6',
];
const SERIES_DASHES: number[][] = [[], [6, 3], [2, 2], [8, 2, 2, 2]];
const SERIES_POINTS = ['circle', 'rect', 'triangle', 'crossRot'];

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

function sumAvailable(values: (number | null)[]): number | null {
    return values.some((value) => value === null)
        ? null
        : values.reduce<number>((total, value) => total + (value ?? 0), 0);
}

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

function changeLabel(change: RiskIndexChange): string {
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

export function OrgRiskTrendsChart({
    agencyId,
    organizationId,
}: {
    agencyId: number;
    organizationId?: number;
}) {
    const [window, setWindow] = useState<Window>(30);
    const [view, setView] = useState<View>('index');
    const [data, setData] = useState<TrendsData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const controller = new AbortController();

        const url = organizationId
            ? `/api/organizations/${organizationId}/risk-trends?days=${window}`
            : `/api/agencies/${agencyId}/organizations/risk-trends?days=${window}`;

        fetch(url, {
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
                    setError('Failed to load organisation risk trends.');
                    setLoading(false);
                }
            });

        return () => controller.abort();
    }, [agencyId, organizationId, window]);

    const noData =
        !loading && !error && (!data || data.organizations.length === 0);
    const organizations = data?.organizations ?? EMPTY_ORGANIZATIONS;
    const dates = useMemo(
        () => organizations[0]?.series.map((point) => point.date) ?? [],
        [organizations],
    );
    const labels = dates.map((date) =>
        new Date(date + 'T00:00:00').toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            ...(data?.all_time && { year: 'numeric' }),
        }),
    );
    const allTimeSuffix = data?.all_time ? ' — all available history' : '';
    const captions: Record<View, string> = {
        index: `Organisation risk index${allTimeSuffix}`,
        severity: `Issue severity breakdown${allTimeSuffix}`,
        activity: `New and resolved issues${allTimeSuffix}`,
        raw: `Raw weighted risk score${allTimeSuffix}`,
    };
    const chartCaption = captions[view];

    const aggregateByDate = useMemo(
        () =>
            dates.map((date) => {
                const points = organizations
                    .map((organization) =>
                        organization.series.find(
                            (point) => point.date === date,
                        ),
                    )
                    .filter(
                        (point): point is SeriesPoint => point !== undefined,
                    );
                const breakdowns = points.map(
                    (point) => point.trend.severity_breakdown,
                );
                const severity = Object.fromEntries(
                    SEVERITIES.map((key) => [
                        key,
                        sumAvailable(
                            breakdowns.map(
                                (breakdown) => breakdown?.[key] ?? null,
                            ),
                        ),
                    ]),
                ) as Record<Severity, number | null>;

                return {
                    date,
                    severity,
                    newIssues: sumAvailable(
                        points.map((point) => point.trend.new_issues),
                    ),
                    resolvedIssues: sumAvailable(
                        points.map((point) => point.trend.resolved_issues),
                    ),
                    delta30d: sumAvailable(
                        points.map((point) => point.trend.net_issue_delta_30d),
                    ),
                };
            }),
        [dates, organizations],
    );

    const isBarChart = view === 'severity';
    const chartData =
        view === 'index'
            ? {
                  labels,
                  datasets: organizations.map((organization, index) => ({
                      label: organization.name,
                      data: data?.all_time
                          ? organization.series.map((point) => ({
                                x: new Date(point.date + 'T00:00:00').getTime(),
                                y: point.trend.risk_index,
                            }))
                          : organization.series.map(
                                (point) => point.trend.risk_index,
                            ),
                      borderColor: SERIES_COLORS[index % SERIES_COLORS.length],
                      backgroundColor: 'transparent',
                      borderDash: SERIES_DASHES[index % SERIES_DASHES.length],
                      tension: 0.3,
                      pointRadius: 3,
                      pointStyle: SERIES_POINTS[
                          index % SERIES_POINTS.length
                      ] as 'circle' | 'rect' | 'triangle' | 'crossRot',
                      spanGaps: data?.all_time,
                  })),
              }
            : view === 'severity'
              ? {
                    labels,
                    datasets: SEVERITIES.map((severity) => ({
                        label: SEVERITY_LABELS[severity],
                        data: aggregateByDate.map(
                            (point) => point.severity[severity],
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
                                  ? aggregateByDate.map((point) => ({
                                        x: new Date(
                                            point.date + 'T00:00:00',
                                        ).getTime(),
                                        y: point.newIssues,
                                    }))
                                  : aggregateByDate.map(
                                        (point) => point.newIssues,
                                    ),
                              borderColor: '#2563eb',
                              backgroundColor: 'transparent',
                              tension: 0.3,
                              pointRadius: 3,
                          },
                          {
                              label: 'Resolved issues',
                              data: data?.all_time
                                  ? aggregateByDate.map((point) => ({
                                        x: new Date(
                                            point.date + 'T00:00:00',
                                        ).getTime(),
                                        y: point.resolvedIssues,
                                    }))
                                  : aggregateByDate.map(
                                        (point) => point.resolvedIssues,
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
                      datasets: organizations.map((organization, index) => ({
                          label: organization.name,
                          data: data?.all_time
                              ? organization.series.map((point) => ({
                                    x: new Date(
                                        point.date + 'T00:00:00',
                                    ).getTime(),
                                    y:
                                        point.trend.raw_score !== null &&
                                        point.trend.raw_score > 0
                                            ? point.trend.raw_score
                                            : null,
                                }))
                              : organization.series.map((point) =>
                                    point.trend.raw_score !== null &&
                                    point.trend.raw_score > 0
                                        ? point.trend.raw_score
                                        : null,
                                ),
                          borderColor:
                              SERIES_COLORS[index % SERIES_COLORS.length],
                          backgroundColor: 'transparent',
                          borderDash:
                              SERIES_DASHES[index % SERIES_DASHES.length],
                          tension: 0.3,
                          pointRadius: 3,
                          pointStyle: SERIES_POINTS[
                              index % SERIES_POINTS.length
                          ] as 'circle' | 'rect' | 'triangle' | 'crossRot',
                          spanGaps: data?.all_time,
                      })),
                  };

    const options: ChartOptions<'line'> = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                display: view !== 'severity',
                position: 'bottom',
            },
            tooltip: {
                callbacks: {
                    ...(data?.all_time &&
                        !isBarChart && {
                            title: (items) => dates[items[0]?.dataIndex] ?? '',
                        }),
                    label: (item) => {
                        if (view === 'index') {
                            const point =
                                organizations[item.datasetIndex]?.series[
                                    item.dataIndex
                                ];

                            return `${item.dataset.label}: ${point?.trend.risk_index ?? 'Unavailable'} (${point?.trend.audited_property_count ?? 'not recorded'} properties with coverage, ${point?.trend.audited_page_count ?? 'unavailable'} audited pages)`;
                        }

                        if (view === 'severity') {
                            return `${item.dataset.label}: ${item.formattedValue} distinct issues`;
                        }

                        if (view === 'activity') {
                            return `${item.dataset.label}: ${item.formattedValue}`;
                        }

                        const point =
                            organizations[item.datasetIndex]?.series[
                                item.dataIndex
                            ];

                        return `${item.dataset.label}: ${point?.trend.raw_score ?? 'Unavailable'} raw weighted score`;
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
            ? organizations.flatMap((organization) =>
                  organization.series.map((point) => ({
                      key: `${organization.id}-${point.date}`,
                      cells: [
                          organization.name,
                          point.date,
                          point.trend.risk_index ??
                              unavailableLabel(point.trend),
                          point.trend.risk_band ??
                              unavailableLabel(point.trend),
                          point.trend.audited_property_count ?? 'Not recorded',
                          point.trend.audited_page_count ??
                              unavailableLabel(point.trend),
                          point.trend.persistence_count ??
                              unavailableLabel(point.trend),
                      ],
                  })),
              )
            : view === 'severity'
              ? aggregateByDate.map((point) => ({
                    key: point.date,
                    cells: [
                        point.date,
                        ...SEVERITIES.map(
                            (severity) =>
                                point.severity[severity] ?? 'Unavailable',
                        ),
                        sumAvailable(
                            SEVERITIES.map(
                                (severity) => point.severity[severity],
                            ),
                        ) ?? 'Unavailable',
                    ],
                }))
              : view === 'activity'
                ? aggregateByDate.map((point) => ({
                      key: point.date,
                      cells: [
                          point.date,
                          point.newIssues ?? 'Unavailable',
                          point.resolvedIssues ?? 'Unavailable',
                          point.delta30d ?? 'Unavailable',
                      ],
                  }))
                : organizations.flatMap((organization) =>
                      organization.series.map((point) => ({
                          key: `${organization.id}-${point.date}`,
                          cells: [
                              organization.name,
                              point.date,
                              point.trend.raw_score ??
                                  unavailableLabel(point.trend),
                              point.trend.raw_score === null
                                  ? unavailableLabel(point.trend)
                                  : point.trend.raw_score === 0
                                    ? 'Excluded: zero'
                                    : 'Included',
                          ],
                      })),
                  );
    const tableColumns =
        view === 'index'
            ? [
                  'Organisation',
                  'Date',
                  'Risk index',
                  'Risk band',
                  'Properties with audited pages',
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
                : ['Organisation', 'Date', 'Raw weighted score', 'Plot status'];

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <ToggleGroup
                    type="single"
                    value={view}
                    onValueChange={(value) => {
                        if (value) setView(value as View);
                    }}
                    variant="outline"
                    size="sm"
                    aria-label="Risk trend visualization"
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
                    aria-label="Risk trend timeframe"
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
                        Loading organisation risk trends
                    </span>
                    <Skeleton className="h-48 w-full rounded" />
                </div>
            )}
            {error && (
                <p className="text-sm text-destructive" role="alert">
                    {error}
                </p>
            )}
            {noData && (
                <p className="text-sm">No organisation risk data yet.</p>
            )}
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
                <div className="space-y-2 text-sm text-muted-foreground">
                    <p>
                        {data.trend_definition?.formula ??
                            'Index is based on severity-weighted points per distinct audited page.'}{' '}
                        Severity points: Critical 4, High 3, Medium 2, Low 1.
                        Calendar-day age multipliers: 0–30 days 1, 31–60 days
                        1.25, 61–90 days 1.5, over 90 days 2. WCAG multipliers:
                        A 1.5, AA 1.25, AAA 1. Bands: Low 0–24, Moderate 25–49,
                        High 50–74, Critical 75–100. Coverage is the distinct
                        page URLs audited in any completed scan; issues outside
                        a property's coverage are excluded. Organization totals
                        include only properties with audited pages. Historical
                        status must be recoverable. Missing or unknown WCAG
                        criteria use a neutral multiplier. Historical snapshots
                        remain unavailable until explicitly rebuilt. Distinct
                        linked scan persistence is shown separately and is not
                        included in the index. This index is a prioritization
                        aid, not a compliance determination.
                    </p>
                    <div>
                        <p className="font-medium text-foreground">
                            Risk index comparison (latest snapshot at least 30
                            days earlier)
                        </p>
                        <ul>
                            {organizations.map((organization) => (
                                <li key={organization.id}>
                                    {organization.name}:{' '}
                                    {changeLabel(
                                        organization.risk_index_change_30d ??
                                            null,
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            )}
            {!loading && !error && view === 'raw' && (
                <p className="text-sm text-muted-foreground">
                    Raw weighted scores count each active issue once and use a
                    logarithmic axis. Persistence is separate. Zero values are
                    excluded from the plot and retained in this table.
                </p>
            )}

            {!loading && !error && data && organizations.length > 0 && (
                <>
                    <div className="h-55">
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
