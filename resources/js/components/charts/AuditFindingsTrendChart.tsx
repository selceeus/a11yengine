import type { ChartOptions } from 'chart.js';
import { useEffect, useId, useRef, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { trend } from '@/routes/api/properties/audits';
import { ChartDataTable } from './ChartDataTable';
import { historyDateScale } from './history-date-scale';
import { useChartThemeColors } from './use-chart-theme-colors';

type HistoryPoint = {
    id: number;
    finding_count: number | null;
    completed_at: string;
};

type TrendData = {
    scan_history: HistoryPoint[];
    scan_history_all_time: boolean;
};

export function AuditFindingsTrendChart({
    propertyId,
}: {
    propertyId: number;
}) {
    const [timeWindow, setTimeWindow] = useState<'all' | 7 | 30 | 90>('all');
    const [retry, setRetry] = useState(0);
    const [data, setData] = useState<TrendData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const selectedWindowRef = useRef<HTMLButtonElement>(null);
    const descriptionId = useId();
    const colors = useChartThemeColors();

    useEffect(() => {
        const controller = new AbortController();

        const query =
            timeWindow === 'all'
                ? { scan_history_range: 'all' }
                : { days: timeWindow };

        fetch(trend.url(propertyId, { query }), {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
        })
            .then((response) => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return response.json() as Promise<TrendData>;
            })
            .then((result) => {
                if (controller.signal.aborted) return;
                setData(result);
                setLoading(false);
            })
            .catch(() => {
                if (controller.signal.aborted) return;
                setError(
                    'Failed to load scan finding counts. Please try again.',
                );
                setLoading(false);
            });

        return () => controller.abort();
    }, [propertyId, timeWindow, retry]);

    const history = data?.scan_history ?? [];
    const recordedCount = history.filter(
        (point) => point.finding_count !== null,
    ).length;
    const showingAllHistory =
        timeWindow === 'all' || data?.scan_history_all_time === true;
    const caption = showingAllHistory
        ? 'Scan finding counts - all available history'
        : `Scan finding counts in the last ${timeWindow} days`;
    const historyNotice = showingAllHistory
        ? timeWindow === 'all'
            ? 'Showing all available history. '
            : `No completed scans in the last ${timeWindow} days. Showing all available history. `
        : '';
    const summary =
        recordedCount === 1
            ? '1 completed scan has a recorded finding count. More scans are needed to compare a trend.'
            : `${recordedCount} completed scans have recorded finding counts.`;
    const dateScale =
        showingAllHistory && history.length > 0
            ? historyDateScale(
                  history.map((point) =>
                      new Date(point.completed_at).getTime(),
                  ),
              )
            : undefined;
    const options: ChartOptions<'line'> = {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
            legend: { display: false },
            tooltip: {
                callbacks: {
                    title: (items) =>
                        `Scan #${history[items[0].dataIndex]?.id}`,
                    label: (item) => `${item.parsed.y} findings`,
                },
            },
        },
        scales: {
            x: {
                ...dateScale,
                ticks: {
                    ...dateScale?.ticks,
                    color: colors.text,
                    maxTicksLimit: 4,
                },
                grid: { display: false },
            },
            y: {
                beginAtZero: true,
                suggestedMax: 1,
                title: { display: true, text: 'Findings', color: colors.text },
                ticks: { color: colors.text, precision: 0 },
                grid: { color: colors.grid },
            },
        },
    };

    return (
        <div className="min-w-0">
            <div
                role="group"
                aria-label="Finding count time window"
                className="mb-3 flex flex-wrap gap-2"
            >
                {(['all', 7, 30, 90] as const).map((value) => (
                    <Button
                        key={value}
                        ref={
                            timeWindow === value ? selectedWindowRef : undefined
                        }
                        type="button"
                        variant={timeWindow === value ? 'default' : 'outline'}
                        aria-pressed={timeWindow === value}
                        className="min-h-11 min-w-11"
                        onClick={() => {
                            if (value === timeWindow) return;
                            setLoading(true);
                            setError(null);
                            setTimeWindow(value);
                        }}
                    >
                        {value === 'all' ? 'All history' : `${value} days`}
                    </Button>
                ))}
            </div>
            <p role="status" className="mb-3 text-sm text-muted-foreground">
                {loading
                    ? 'Loading scan finding counts...'
                    : error
                      ? ''
                      : `${historyNotice}${summary}`}
            </p>
            <p
                id={descriptionId}
                className="mb-3 text-sm text-muted-foreground"
            >
                Each point is a completed scan&apos;s recorded finding total.
                Scan coverage may vary, and the same finding may recur across
                scans. These are not unique issue counts or conformance scores.
                Missing totals are unavailable, not zero. AI-generated audit
                summaries are not used.
            </p>
            <div aria-busy={loading}>
                {loading ? (
                    <Skeleton className="h-64 w-full rounded" />
                ) : error ? (
                    <div className="space-y-3">
                        <p role="alert" className="text-sm text-destructive">
                            {error}
                        </p>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                                selectedWindowRef.current?.focus();
                                setError(null);
                                setLoading(true);
                                setRetry((attempt) => attempt + 1);
                            }}
                        >
                            Retry finding counts
                        </Button>
                    </div>
                ) : (
                    <>
                        {recordedCount > 0 ? (
                            <div className="relative h-64 min-w-0">
                                <Line
                                    role="img"
                                    aria-label={`${caption} - line chart`}
                                    aria-describedby={descriptionId}
                                    options={options}
                                    data={{
                                        labels: history.map((point) =>
                                            new Date(
                                                point.completed_at,
                                            ).toLocaleDateString(),
                                        ),
                                        datasets: [
                                            {
                                                label: 'Recorded findings',
                                                data: showingAllHistory
                                                    ? history.map((point) => ({
                                                          x: new Date(
                                                              point.completed_at,
                                                          ).getTime(),
                                                          y: point.finding_count,
                                                      }))
                                                    : history.map(
                                                          (point) =>
                                                              point.finding_count,
                                                      ),
                                                borderColor: colors.text,
                                                pointBackgroundColor:
                                                    colors.text,
                                                pointRadius: 5,
                                                spanGaps: false,
                                            },
                                        ],
                                    }}
                                />
                            </div>
                        ) : (
                            <p className="py-6 text-sm text-muted-foreground">
                                No recorded finding counts are available for
                                this period.
                            </p>
                        )}
                        {history.length > 0 && (
                            <ChartDataTable
                                caption={caption}
                                columns={['Scan', 'Completed', 'Findings']}
                                rows={history.map((point) => ({
                                    key: String(point.id),
                                    cells: [
                                        `Scan #${point.id}`,
                                        new Date(
                                            point.completed_at,
                                        ).toLocaleDateString(),
                                        point.finding_count ?? 'Unavailable',
                                    ],
                                }))}
                            />
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
