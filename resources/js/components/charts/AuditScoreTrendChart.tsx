import type { ChartOptions } from 'chart.js';
import { useEffect, useState } from 'react';
import { Line } from 'react-chartjs-2';

import { Skeleton } from '@/components/ui/skeleton';
import { historyDateScale } from './history-date-scale';
import { useChartThemeColors } from './use-chart-theme-colors';

type HistoryPoint = {
    id: number;
    title: string;
    overall_score: number | null;
    generated_at: string;
};

type TrendData = {
    history: HistoryPoint[];
    audit_count: number;
    previous_score: number | null;
    score_delta: number | null;
    trend_direction: 'improving' | 'declining' | 'stable';
    days: number;
    generated_at: string;
    all_time: boolean;
};

export type AuditScoreTrendChartProps = {
    propertyId: number;
    window?: 7 | 30 | 90;
};

export function AuditScoreTrendChart({
    propertyId,
    window: initialWindow = 30,
}: AuditScoreTrendChartProps) {
    const [days, setDays] = useState<7 | 30 | 90>(initialWindow);
    const [data, setData] = useState<TrendData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const colors = useChartThemeColors();

    useEffect(() => {
        const controller = new AbortController();

        fetch(`/api/properties/${propertyId}/audits/trend?days=${days}`, {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
        })
            .then((res) => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.json() as Promise<TrendData>;
            })
            .then((json) => {
                setData(json);
                setLoading(false);
            })
            .catch((err: unknown) => {
                if (err instanceof Error && err.name !== 'AbortError') {
                    setError('Failed to load audit trend data.');
                    setLoading(false);
                }
            });

        return () => controller.abort();
    }, [propertyId, days]);

    const parsed = (data?.history ?? [])
        .filter((d) => d.overall_score !== null)
        .map((d) => ({ ...d, score: d.overall_score as number }));

    const hasEnoughData =
        parsed.length >= 2 || (data?.all_time && parsed.length === 1);
    const chartCaption = data?.all_time
        ? 'Audit scores — all available history'
        : `Audit scores in the last ${days} days`;

    const chartData = {
        labels: parsed.map((p) =>
            new Date(p.generated_at).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                ...(data?.all_time && { year: 'numeric' }),
            }),
        ),
        datasets: [
            {
                label: 'Score',
                data: data?.all_time
                    ? parsed.map((p) => ({
                          x: new Date(p.generated_at).getTime(),
                          y: p.score,
                      }))
                    : parsed.map((p) => p.score),
                borderColor: '#7c3aed',
                backgroundColor: 'rgba(124,58,237,0.1)',
                fill: true,
                tension: 0.3,
                pointRadius: 5,
                pointBackgroundColor: '#7c3aed',
                pointBorderColor: 'white',
                pointBorderWidth: 2,
            },
        ],
    };

    const options: ChartOptions<'line'> = {
        responsive: true,
        maintainAspectRatio: true,
        aspectRatio: 3,
        plugins: {
            legend: { display: false },
            tooltip: {
                callbacks: {
                    title: (items) => parsed[items[0].dataIndex]?.title ?? '',
                    label: (item) => `Score: ${item.parsed.y}/100`,
                    afterLabel: (item) =>
                        new Date(
                            parsed[item.dataIndex].generated_at,
                        ).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                        }),
                },
            },
        },
        scales: {
            x: {
                ...(data?.all_time &&
                    parsed.length > 0 &&
                    historyDateScale(
                        parsed.map((point) =>
                            new Date(point.generated_at).getTime(),
                        ),
                    )),
                grid: { display: false },
                ticks: { color: colors.text },
            },
            y: {
                min: 0,
                max: 100,
                ticks: { color: colors.text },
                grid: { color: colors.grid },
            },
        },
    };

    return (
        <div className="w-full">
            <div
                role="group"
                aria-label="Trend time window"
                className="mb-3 flex gap-1"
            >
                {([7, 30, 90] as const).map((d) => (
                    <button
                        key={d}
                        type="button"
                        aria-pressed={days === d}
                        onClick={() => {
                            if (d === days) return;
                            setLoading(true);
                            setError(null);
                            setDays(d);
                        }}
                        className={`min-h-6 min-w-8 rounded px-2 py-1 text-xs font-medium transition-colors ${
                            days === d
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground'
                        }`}
                    >
                        {d}
                        <span aria-hidden="true">d</span>
                        <span className="sr-only"> days</span>
                    </button>
                ))}
            </div>

            <p role="status" className="sr-only">
                {loading
                    ? 'Loading audit trend…'
                    : error
                      ? ''
                      : data?.all_time
                        ? `No audits in the last ${days} days. Showing all available history.`
                        : `Showing ${chartCaption.toLowerCase()}.`}
            </p>

            {loading ? (
                <Skeleton className="h-48 w-full rounded" />
            ) : error ? (
                <p
                    role="alert"
                    className="text-sm text-red-700 dark:text-red-400"
                >
                    {error}
                </p>
            ) : (
                <>
                    {data?.all_time && (
                        <p className="text-sm">
                            No audits in the last {days} days. Showing all
                            available history.
                        </p>
                    )}
                    {!hasEnoughData ? (
                        <p className="py-10 text-center text-sm text-muted-foreground">
                            Not enough audit history to show a trend.
                        </p>
                    ) : (
                        <>
                            <Line
                                data={chartData}
                                options={options}
                                aria-label={`${chartCaption} – line chart`}
                                role="img"
                            />
                            <p className="mt-1 text-right text-xs text-muted-foreground">
                                {data?.audit_count ?? 0} audit
                                {(data?.audit_count ?? 0) !== 1 ? 's' : ''}
                                {!data?.all_time && ` in the last ${days} days`}
                            </p>
                        </>
                    )}
                    {parsed.length > 0 && (
                        <table className="mt-4 w-full text-sm">
                            <caption className="text-left font-medium">
                                {chartCaption}
                            </caption>
                            <thead>
                                <tr>
                                    <th scope="col" className="text-left">
                                        Audit
                                    </th>
                                    <th scope="col" className="text-left">
                                        Date
                                    </th>
                                    <th scope="col" className="text-right">
                                        Score
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {parsed.map((point) => (
                                    <tr key={point.id}>
                                        <td>{point.title}</td>
                                        <td>
                                            {new Date(
                                                point.generated_at,
                                            ).toLocaleDateString()}
                                        </td>
                                        <td className="text-right">
                                            {point.score}/100
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </>
            )}
        </div>
    );
}
