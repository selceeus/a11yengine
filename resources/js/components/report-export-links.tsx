import { ChevronDown, Download } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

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
    const [open, setOpen] = useState(false);

    return (
        <DropdownMenu open={open} onOpenChange={setOpen}>
            <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline">
                    <Download aria-hidden="true" />
                    Download report
                    <ChevronDown aria-hidden="true" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                className="max-h-[var(--radix-dropdown-menu-content-available-height)] max-w-[calc(100vw-2rem)] overflow-y-auto"
                onKeyDown={(event) => {
                    if (event.key === 'Tab') {
                        setOpen(false);
                    }
                }}
            >
                {formatOrder
                    .filter((format) => formats.includes(format))
                    .map((format) => (
                        <DropdownMenuItem key={format} asChild>
                            <a href={urlFor(format)} download>
                                {formatLabels[format]}
                            </a>
                        </DropdownMenuItem>
                    ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
