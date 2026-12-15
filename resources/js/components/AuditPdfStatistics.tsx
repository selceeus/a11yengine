export type AuditPdfDocument = {
    id: number;
    filename: string | null;
    url: string;
    violation_count: number | null;
};

export type AuditPdfStatistics = {
    scan_id: number;
    scan_date: string;
    pdf_count: number;
    violation_count: number;
    documents: AuditPdfDocument[];
};

export function AuditPdfStatisticsSection({
    statistics,
}: {
    statistics: AuditPdfStatistics[];
}) {
    const scansWithPdfs = statistics.filter(
        (scan) => scan.documents.length > 0,
    );

    return (
        <section
            aria-labelledby="audit-pdf-statistics-heading"
            className="min-w-0 bg-card p-6"
        >
            <h2 id="audit-pdf-statistics-heading" className="mb-2 text-sm">
                PDFs and violations
            </h2>
            <p className="text-sm text-muted-foreground">
                PDF documents and their violations are listed separately from
                the scan totals.
            </p>
            {scansWithPdfs.length > 0 ? (
                <div className="mt-4 space-y-6">
                    {scansWithPdfs.map((scan) => {
                        const documentsCaptionId = `audit-pdf-documents-${scan.scan_id}-caption`;

                        return (
                            <div key={scan.scan_id}>
                                <h3 className="text-sm font-semibold">
                                    {scan.scan_date} (scan #{scan.scan_id})
                                </h3>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    {scan.pdf_count} PDFs ·{' '}
                                    {scan.violation_count} PDF violations
                                </p>
                                <div
                                    className="mt-3 max-w-full min-w-0 overflow-x-auto rounded-md border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                    tabIndex={0}
                                    role="region"
                                    aria-labelledby={documentsCaptionId}
                                >
                                    <table className="data-table w-full min-w-[20rem] text-sm">
                                        <caption
                                            id={documentsCaptionId}
                                            className="sr-only"
                                        >
                                            PDF documents for {scan.scan_date}{' '}
                                            (scan #{scan.scan_id})
                                        </caption>
                                        <thead className="border-b text-xs text-muted-foreground">
                                            <tr>
                                                <th
                                                    scope="col"
                                                    className="px-3 py-2 text-left font-medium"
                                                >
                                                    PDF
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="px-3 py-2 text-right font-medium"
                                                >
                                                    Violations
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {scan.documents.map((document) => (
                                                <tr
                                                    key={document.id}
                                                    className="border-b last:border-0"
                                                >
                                                    <th
                                                        scope="row"
                                                        className="max-w-[24rem] px-3 py-2 text-left font-medium break-all"
                                                    >
                                                        {document.filename ??
                                                            document.url}
                                                    </th>
                                                    <td className="px-3 py-2 text-right tabular-nums">
                                                        {document.violation_count ??
                                                            'Not available'}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <p className="mt-3 text-sm text-muted-foreground">
                    No PDFs were found in the scans included in this report.
                </p>
            )}
        </section>
    );
}
