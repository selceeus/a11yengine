export type ScanFindingStatistics = {
    scan_id: number;
    scan_date: string;
    total_issues: number;
    critical: number;
    serious: number;
    moderate: number;
    minor: number;
};

const severityColumns = [
    { key: 'critical', label: 'Critical' },
    { key: 'serious', label: 'Serious' },
    { key: 'moderate', label: 'Moderate' },
    { key: 'minor', label: 'Minor' },
] as const;

export function FindingStatisticsTable({
    statistics,
    captionId,
    caption = 'Finding counts for each completed scan',
    totalLabel = 'Total violations',
    emptyMessage = 'No completed scans are available for this audit.',
}: {
    statistics: ScanFindingStatistics[];
    captionId: string;
    caption?: string;
    totalLabel?: string;
    emptyMessage?: string;
}) {
    if (statistics.length === 0) {
        return (
            <p className="mt-3 text-sm text-muted-foreground">{emptyMessage}</p>
        );
    }

    return (
        <div
            className="mt-4 max-w-full min-w-0 overflow-x-auto rounded-md border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            tabIndex={0}
            role="region"
            aria-labelledby={captionId}
        >
            <table className="data-table w-full min-w-[40rem] text-sm">
                <caption id={captionId} className="sr-only">
                    {caption}
                </caption>
                <thead className="border-b text-xs text-muted-foreground">
                    <tr>
                        <th
                            scope="col"
                            className="px-3 py-2 text-left font-medium"
                        >
                            Scan date
                        </th>
                        <th
                            scope="col"
                            className="px-3 py-2 text-right font-medium"
                        >
                            {totalLabel}
                        </th>
                        {severityColumns.map(({ key, label }) => (
                            <th
                                key={key}
                                scope="col"
                                className="px-3 py-2 text-right font-medium"
                            >
                                {label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {statistics.map((scan) => (
                        <tr
                            key={scan.scan_id}
                            className="border-b last:border-0"
                        >
                            <th
                                scope="row"
                                className="px-3 py-2 text-left font-medium"
                            >
                                {scan.scan_date} (scan #{scan.scan_id})
                            </th>
                            <td className="px-3 py-2 text-right tabular-nums">
                                {scan.total_issues}
                            </td>
                            {severityColumns.map(({ key }) => (
                                <td
                                    key={key}
                                    className="px-3 py-2 text-right tabular-nums"
                                >
                                    {scan[key]}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
