import { ChartOptions } from 'chart.js';
import { useEffect, useState } from 'react';
import { Line } from 'react-chartjs-2';

import { Skeleton } from '@/components/ui/skeleton';
import { ChartDataTable } from './ChartDataTable';
import { historyDateScale } from './history-date-scale';

type DayPoint = {
    date: string;
    scans: number;
    violations: number;
};

type ActivityData = {
    days: DayPoint[];
    generated_at: string;
    all_time: boolean;
};

export type ScanActivityChartProps = {
    agencyId: number;
    organizationId?: number;
};

export function ScanActivityChart({ agencyId, organizationId }: ScanActivityChartProps) {
    const [data, setData] = useState<ActivityData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError(null);

        const url = organizationId
            ? `/api/organizations/${organizationId}/scans/activity`
            : `/api/agencies/${agencyId}/scans/activity`;

        fetch(url, {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
        })
            .then((res) => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.json() as Promise<ActivityData>;
            })
            .then((json) => {
                setData(json);
                setLoading(false);
            })
            .catch((err: unknown) => {
                if (err instanceof Error && err.name !== 'AbortError') {
                    setError('Failed to load scan activity.');
                    setLoading(false);
                }
            });

        return () => controller.abort();
    }, [agencyId, organizationId]);

    if (loading) return <Skeleton className="h-48 w-full rounded" />;
    if (error) return <p className="text-sm text-destructive">{error}</p>;

    const days = data?.days ?? [];
    const totalScans = days.reduce((s, d) => s + d.scans, 0);
    const chartCaption = data?.all_time ? 'Scan activity — all available history' : 'Scan activity';

    const chartData = {
        labels: days.map((d) =>
            new Date(d.date + 'T00:00:00').toLocaleDateString(undefined, {
                month: 'short', day: 'numeric', ...(data?.all_time && { year: 'numeric' }),
            }),
        ),
        datasets: [
            {
                label: 'Scans',
                data: data?.all_time
                    ? days.map((d) => ({ x: new Date(d.date + 'T00:00:00').getTime(), y: d.scans }))
                    : days.map((d) => d.scans),
                borderColor: '#2563eb',
                backgroundColor: 'rgba(37,99,235,0.1)',
                fill: true,
                tension: 0.3,
                pointRadius: 4,
                pointBackgroundColor: '#2563eb',
                pointBorderColor: 'white',
                pointBorderWidth: 2,
            },
        ],
    };

    const options: ChartOptions<'line'> = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: false },
            tooltip: {
                callbacks: {
                    ...(data?.all_time && { title: (items) => days[items[0]?.dataIndex]?.date ?? '' }),
                    label: (item) => {
                        const pt = days[item.dataIndex];
                        return [`Scans: ${pt.scans}`, `Violations: ${pt.violations}`];
                    },
                },
            },
        },
        scales: {
            x: {
                ...(data?.all_time && historyDateScale(days.map((day) => new Date(day.date + 'T00:00:00').getTime()))),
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
        <div className="w-full">
            <div className="h-[180px]">
                <Line
                    data={chartData}
                    options={options}
                    aria-label={`${chartCaption} – line chart`}
                    role="img"
                />
            </div>
            <p className="mt-1 text-right text-xs text-muted-foreground">
                {data?.all_time && 'No scans in the last 30 days. Showing all available history: '}
                {totalScans} completed scan{totalScans !== 1 ? 's' : ''}{!data?.all_time && ' in the last 30 days'}
            </p>
            <ChartDataTable
                caption={chartCaption}
                columns={['Date', 'Scans', 'Violations']}
                rows={days.map((day) => ({ key: day.date, cells: [day.date, day.scans, day.violations] }))}
            />
        </div>
    );
}
