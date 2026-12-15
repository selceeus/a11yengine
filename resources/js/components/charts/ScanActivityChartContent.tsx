import type { ChartOptions } from 'chart.js';
import { useId } from 'react';
import { Line } from 'react-chartjs-2';

import { ChartDataTable } from './ChartDataTable';
import { historyDateScale } from './history-date-scale';

type DayPoint = {
    date: string;
    scans: number;
    violations: number;
};

export type ActivityData = {
    days: DayPoint[];
    generated_at: string;
    all_time: boolean;
    timezone: string;
};

export function ScanActivityChartContent({
    data,
    property = false,
}: {
    data: ActivityData | null;
    property?: boolean;
}) {
    const days = data?.days ?? [];
    const timezoneDescriptionId = useId();
    const totalScans = days.reduce((s, d) => s + d.scans, 0);
    const title = property ? 'Property scan activity' : 'Scan activity';
    const chartCaption = data?.all_time
        ? `${title} — all available history`
        : title;

    const chartData = {
        labels: days.map((d) =>
            new Date(d.date + 'T00:00:00').toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                ...(data?.all_time && { year: 'numeric' }),
            }),
        ),
        datasets: [
            {
                label: 'Scans',
                data: data?.all_time
                    ? days.map((d) => ({
                          x: new Date(d.date + 'T00:00:00').getTime(),
                          y: d.scans,
                      }))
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
                    ...(data?.all_time && {
                        title: (items) => days[items[0]?.dataIndex]?.date ?? '',
                    }),
                    label: (item) => {
                        const pt = days[item.dataIndex];
                        return [
                            `Scans: ${pt.scans}`,
                            `Violations: ${pt.violations}`,
                        ];
                    },
                },
            },
        },
        scales: {
            x: {
                ...(data?.all_time &&
                    historyDateScale(
                        days.map((day) =>
                            new Date(day.date + 'T00:00:00').getTime(),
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
        <div className={property ? 'flex flex-col' : 'w-full'}>
            <div className={property ? 'h-40' : 'h-[180px]'}>
                <Line
                    data={chartData}
                    options={options}
                    aria-label={
                        property
                            ? data?.all_time
                                ? chartCaption
                                : 'Scan activity over the last 30 days'
                            : `${chartCaption} – line chart`
                    }
                    role="img"
                    aria-describedby={
                        data?.timezone ? timezoneDescriptionId : undefined
                    }
                    style={property ? { height: '100%' } : undefined}
                />
            </div>
            <p
                className={
                    property
                        ? 'mt-1 shrink-0 text-right text-xs text-muted-foreground'
                        : 'mt-1 text-right text-xs text-muted-foreground'
                }
            >
                {data?.all_time &&
                    'No scans in the last 30 days. Showing all available history: '}
                {totalScans} completed scan{totalScans !== 1 ? 's' : ''}
                {!data?.all_time && ' in the last 30 days'}
            </p>
            {data?.timezone && (
                <p
                    id={timezoneDescriptionId}
                    className="text-xs text-muted-foreground"
                >
                    Dates shown in {data.timezone}.
                </p>
            )}
            <ChartDataTable
                caption={
                    data?.timezone
                        ? `${chartCaption} (${data.timezone})`
                        : chartCaption
                }
                columns={['Date', 'Scans', 'Violations']}
                rows={days.map((day) => ({
                    key: day.date,
                    cells: [day.date, day.scans, day.violations],
                }))}
            />
        </div>
    );
}
