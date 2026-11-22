type ChartDataTableProps = {
    caption: string;
    columns: string[];
    rows: { key: string; cells: (string | number)[] }[];
};

export function ChartDataTable({
    caption,
    columns,
    rows,
}: ChartDataTableProps) {
    return (
        <details className="mt-3 text-sm">
            <summary className="cursor-pointer">
                View {caption.toLowerCase()} data table
            </summary>
            <div
                className="overflow-x-auto"
                role="region"
                aria-label={caption}
                tabIndex={0}
            >
                <table className="w-full text-left">
                    <caption className="text-left font-medium">
                        {caption}
                    </caption>
                    <thead>
                        <tr>
                            {columns.map((column) => (
                                <th key={column} scope="col" className="pr-4">
                                    {column}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row) => (
                            <tr key={row.key}>
                                {row.cells.map((cell, index) => (
                                    <td key={columns[index]} className="pr-4">
                                        {cell}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </details>
    );
}
