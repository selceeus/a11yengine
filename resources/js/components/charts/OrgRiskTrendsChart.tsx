import { ChartOptions } from 'chart.js';
import { useEffect, useState } from 'react';
import { Line } from 'react-chartjs-2';

import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ChartDataTable } from './ChartDataTable';
import { historyDateScale } from './history-date-scale';

type SeriesPoint = {
    date: string;
    risk_score: number | null;
    open_issues: number | null;
};

type OrgSeries = {
    id: number;
    name: string;
    series: SeriesPoint[];
};

type TrendsData = {
    organizations: OrgSeries[];
    days: string[];
    generated_at: string;
    all_time: boolean;
};

export type OrgRiskTrendsChartProps = {
    agencyId: number;
    organizationId?: number;
};

type Window = 7 | 30 | 90;

const WINDOWS: { label: string; value: Window }[] = [
    { label: '7d', value: 7 },
    { label: '30d', value: 30 },
    { label: '90d', value: 90 },
];

const TABLEAU10 = [
    '#4e79a7',
    '#f28e2b',
    '#e15759',
    '#76b7b2',
    '#59a14f',
    '#edc948',
    '#b07aa1',
    '#ff9da7',
    '#9c755f',
    '#bab0ac',
];

export function OrgRiskTrendsChart({
    agencyId,
    organizationId,
}: OrgRiskTrendsChartProps) {
    const [window, setWindow] = useState<Window>(30);
    const [data, setData] = useState<TrendsData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError(null);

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
    const orgs = data?.organizations ?? [];
    const allDates = orgs[0]?.series.map((p) => p.date) ?? [];
    const chartCaption = data?.all_time
        ? 'Organisation risk trends — all available history'
        : 'Organisation risk trends';

    const chartData = {
        labels: allDates.map((d) =>
            new Date(d + 'T00:00:00').toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                ...(data?.all_time && { year: 'numeric' }),
            }),
        ),
        datasets: orgs.map((org, i) => ({
            label: org.name,
            data: data?.all_time
                ? org.series.map((p) => ({
                      x: new Date(p.date + 'T00:00:00').getTime(),
                      y: p.risk_score,
                  }))
                : org.series.map((p) => p.risk_score),
            borderColor: TABLEAU10[i % TABLEAU10.length],
            backgroundColor: 'transparent',
            tension: 0.3,
            pointRadius: 3,
            spanGaps: data?.all_time,
        })),
    };

    const options: ChartOptions<'line'> = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: true, position: 'bottom' },
            tooltip: {
                callbacks: {
                    ...(data?.all_time && {
                        title: (items) => allDates[items[0]?.dataIndex] ?? '',
                    }),
                    label: (item) => {
                        const org = orgs[item.datasetIndex];
                        const pt = org?.series[item.dataIndex];
                        return `${org?.name ?? ''}: ${pt?.risk_score ?? 0} (${pt?.open_issues ?? 0} issues)`;
                    },
                },
            },
        },
        scales: {
            x: {
                ...(data?.all_time &&
                    historyDateScale(
                        allDates.map((date) =>
                            new Date(date + 'T00:00:00').getTime(),
                        ),
                    )),
                grid: { display: false },
            },
            y: {
                min: 0,
                ticks: { color: 'var(--muted-foreground)' as string },
                grid: { color: 'rgba(0,0,0,0.06)' },
            },
        },
    };

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <ToggleGroup
                    type="single"
                    value={String(window)}
                    onValueChange={(v) => {
                        if (v) setWindow(Number(v) as Window);
                    }}
                    variant="outline"
                    size="sm"
                >
                    {WINDOWS.map((w) => (
                        <ToggleGroupItem
                            key={w.value}
                            value={String(w.value)}
                            aria-label={`Last ${w.value} days`}
                        >
                            {w.label}
                        </ToggleGroupItem>
                    ))}
                </ToggleGroup>
            </div>

            {loading && <Skeleton className="h-48 w-full rounded" />}
            {error && <p className="text-sm text-destructive">{error}</p>}
            {noData && (
                <p className="text-sm">No organisation risk data yet.</p>
            )}
            {!loading && !error && data?.all_time && (
                <p className="text-sm">
                    No data in the last {window} days. Showing all available
                    history.
                </p>
            )}

            {!loading && !error && data && data.organizations.length > 0 && (
                <>
                    <div className="h-55">
                        <Line
                            data={chartData}
                            options={options}
                            aria-label={`${chartCaption} – line chart`}
                            role="img"
                        />
                    </div>
                    <ChartDataTable
                        caption={chartCaption}
                        columns={[
                            'Organisation',
                            'Date',
                            'Risk score',
                            'Open issues',
                        ]}
                        rows={orgs.flatMap((org) =>
                            org.series.map((point) => ({
                                key: `${org.id}-${point.date}`,
                                cells: [
                                    org.name,
                                    point.date,
                                    point.risk_score ?? 'No snapshot',
                                    point.open_issues ?? 'No snapshot',
                                ],
                            })),
                        )}
                    />
                </>
            )}
        </div>
    );
}
