import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';

export type ReportExportFormat = 'json' | 'csv' | 'html' | 'pdf';

const formatLabels: Record<ReportExportFormat, string> = {
    json: 'Download JSON report',
    csv: 'Download CSV report',
    html: 'Download HTML report',
    pdf: 'Download tagged PDF report',
};

const formatOrder: ReportExportFormat[] = ['html', 'pdf', 'csv', 'json'];

type ReportExportLinksProps = {
    urlFor: (format: ReportExportFormat) => string;
    formats?: ReportExportFormat[];
};

export function ReportExportLinks({
    urlFor,
    formats = formatOrder,
}: ReportExportLinksProps) {
    return (
        <ul
            aria-label="Export report"
            className="flex flex-wrap items-center gap-2"
        >
            {formatOrder
                .filter((format) => formats.includes(format))
                .map((format) => (
                    <li key={format}>
                        <Button variant="outline" size="sm" asChild>
                            <a href={urlFor(format)} download>
                                <Download
                                    aria-hidden="true"
                                    className="mr-1.5 h-3.5 w-3.5"
                                />
                                {formatLabels[format]}
                            </a>
                        </Button>
                    </li>
                ))}
        </ul>
    );
}
