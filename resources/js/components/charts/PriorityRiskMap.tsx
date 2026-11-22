import type { ChartOptions } from 'chart.js';
import { useEffect, useState } from 'react';
import { Bar } from 'react-chartjs-2';

import { ChartDataTable } from '@/components/charts/ChartDataTable';
import { Skeleton } from '@/components/ui/skeleton';
import type { RiskPage } from '@/lib/riskMapLayout';

export type PriorityItem = {
    rank: number;
    issue_id: number;
    title: string;
    rule_key: string;
    severity: string;
    risk_reduction_score: number;
    ease_of_remediation: string;
    affected_page_urls: string[];
    quick_win: boolean;
};

export type PriorityRiskMapProps = {
    siteId: number | null;
    priorityItems: PriorityItem[];
};

function riskLevel(score: number): string {
    if (score >= 70) return 'High';
    if (score >= 40) return 'Medium';
    return 'Low';
}

function riskColor(score: number): string {
    if (score >= 70) return '#ef4444';
    if (score >= 40) return '#f97316';
    return '#22c55e';
}

export function PriorityRiskMap({
    siteId,
    priorityItems,
}: PriorityRiskMapProps) {
    const [result, setResult] = useState<
        | { siteId: number; data: RiskPage[]; error: null }
        | { siteId: number; data: null; error: string }
        | null
    >(null);

    useEffect(() => {
        if (!siteId) return;

        const controller = new AbortController();
        fetch(`/api/sites/${siteId}/risk-map`, {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
        })
            .then((response) => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return response.json() as Promise<RiskPage[]>;
            })
            .then((pages) => {
                setResult({ siteId, data: pages, error: null });
            })
            .catch((err: unknown) => {
                if (err instanceof Error && err.name === 'AbortError') return;
                setResult({
                    siteId,
                    data: null,
                    error: 'Failed to load risk map data.',
                });
            });

        return () => controller.abort();
    }, [siteId]);

    if (!siteId)
        return (
            <p className="text-sm text-muted-foreground">
                No property selected.
            </p>
        );
    if (!result || result.siteId !== siteId)
        return <Skeleton className="h-96 w-full rounded" />;
    if (result.error)
        return (
            <p role="alert" className="text-sm text-destructive">
                {result.error}
            </p>
        );
    const data = result.data;
    if (!data || data.length === 0)
        return (
            <p className="text-sm text-muted-foreground">
                No page risk data available for this property.
            </p>
        );

    const priorityMeta = new Map<string, { rank: number; score: number }>();
    for (const item of priorityItems) {
        for (const url of item.affected_page_urls) {
            const previous = priorityMeta.get(url);
            if (!previous || item.rank < previous.rank) {
                priorityMeta.set(url, {
                    rank: item.rank,
                    score: item.risk_reduction_score,
                });
            }
        }
    }

    const chartData = {
        labels: data.map((page) => {
            const path = page.url.replace(/^https?:\/\/[^/]+/, '') || '/';
            return path.length > 32 ? `${path.slice(0, 30)}…` : path;
        }),
        datasets: [
            {
                label: 'Risk score',
                data: data.map((page) => page.riskScore),
                backgroundColor: data.map((page) =>
                    priorityMeta.has(page.url)
                        ? '#f59e0b'
                        : riskColor(page.riskScore),
                ),
                borderRadius: 4,
            },
        ],
    };
    const options: ChartOptions<'bar'> = {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: { display: false },
            tooltip: {
                callbacks: {
                    title: (items) => data[items[0].dataIndex].url,
                    label: (item) => {
                        const page = data[item.dataIndex];
                        const priority = priorityMeta.get(page.url);
                        return [
                            `Risk score: ${page.riskScore} (${riskLevel(page.riskScore)})`,
                            `Issues: ${page.issueCount}`,
                            `Lighthouse accessibility: ${page.lighthouseAccessibility}`,
                            priority
                                ? `Priority rank: ${priority.rank}; risk reduction: ${priority.score}`
                                : 'Not a priority fix page',
                        ];
                    },
                },
            },
        },
        scales: {
            x: { min: 0, max: 100 },
            y: { grid: { display: false } },
        },
    };

    return (
        <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
                Risk scores by page. Priority fix pages are highlighted. High
                risk is 70 or above, medium is 40–69, and low is below 40.
            </p>
            <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
                <span>
                    <span
                        aria-hidden="true"
                        className="mr-1 inline-block h-3 w-3 rounded-sm bg-amber-500"
                    />
                    Priority fix
                </span>
                <span>
                    <span
                        aria-hidden="true"
                        className="mr-1 inline-block h-3 w-3 rounded-sm bg-red-500"
                    />
                    High risk
                </span>
                <span>
                    <span
                        aria-hidden="true"
                        className="mr-1 inline-block h-3 w-3 rounded-sm bg-orange-500"
                    />
                    Medium risk
                </span>
                <span>
                    <span
                        aria-hidden="true"
                        className="mr-1 inline-block h-3 w-3 rounded-sm bg-green-500"
                    />
                    Low risk
                </span>
            </div>
            <div
                className="max-h-96 overflow-auto"
                role="region"
                aria-label="Priority risk chart"
                tabIndex={0}
            >
                <div style={{ height: Math.max(300, data.length * 30) }}>
                    <Bar
                        data={chartData}
                        options={options}
                        role="img"
                        aria-label="Page risk scores; complete values are in the data table"
                    />
                </div>
            </div>
            <ChartDataTable
                caption="Priority risk by page"
                columns={[
                    'Page',
                    'Risk score',
                    'Risk level',
                    'Issues',
                    'Lighthouse accessibility',
                    'Priority rank',
                    'Risk reduction',
                ]}
                rows={data.map((page) => {
                    const priority = priorityMeta.get(page.url);
                    return {
                        key: page.url,
                        cells: [
                            page.url,
                            page.riskScore,
                            riskLevel(page.riskScore),
                            page.issueCount,
                            page.lighthouseAccessibility,
                            priority?.rank ?? 'Not a priority',
                            priority?.score ?? '—',
                        ],
                    };
                })}
            />
        </div>
    );
}
