import { Head, useForm } from '@inertiajs/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
    ShareLinkManager,
    type ShareLinkSummary,
} from '@/components/share-link-manager';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import AppLayout from '@/layouts/app-layout';
import type { BreadcrumbItem } from '@/types';
import ConformanceReportController from '@/actions/App/Http/Controllers/ConformanceReportController';

type Criterion = {
    id: number;
    criterion: string;
    level: 'A' | 'AA';
    title: string;
    conformance: string;
    remarks: string | null;
    auto_suggested: boolean;
    issue_count: number;
    affected_page_count: number;
};

type ConformanceReport = {
    id: number;
    product_name: string;
    product_version: string | null;
    edition: string;
    status: 'draft' | 'published';
    evaluation_methods: string[];
    evaluation_date: string;
    published_at: string | null;
    property: {
        id: number;
        name: string;
        base_url: string;
    };
    criteria: Criterion[];
};

type ConformanceOption = {
    value: string;
    label: string;
};

type CriterionFormData = {
    conformance: string;
    remarks: string;
};

const breadcrumbs = (report: ConformanceReport): BreadcrumbItem[] => [
    {
        title: 'ACR / VPAT Reports',
        href: ConformanceReportController.index.url(),
    },
    {
        title: report.product_name,
        href: ConformanceReportController.show.url({ report: report.id }),
    },
];

function formatConformance(value: string): string {
    return value
        .split('_')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}

function CriterionRow({
    reportId,
    criterion,
    options,
    canEdit,
}: {
    reportId: number;
    criterion: Criterion;
    options: ConformanceOption[];
    canEdit: boolean;
}) {
    const formRef = useRef<HTMLFormElement>(null);
    const [saved, setSaved] = useState(false);
    const [isTakingLong, setIsTakingLong] = useState(false);
    const form = useForm<CriterionFormData>({
        conformance: criterion.conformance,
        remarks: criterion.remarks ?? '',
    });
    const statusId = `criterion-status-${criterion.id}`;
    const remarksId = `criterion-remarks-${criterion.id}`;
    const statusErrorId = `criterion-status-error-${criterion.id}`;
    const remarksErrorId = `criterion-remarks-error-${criterion.id}`;

    useEffect(() => {
        if (!form.processing) {
            return;
        }

        const timeout = window.setTimeout(() => setIsTakingLong(true), 2000);

        return () => window.clearTimeout(timeout);
    }, [form.processing]);

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setSaved(false);
        setIsTakingLong(false);
        form.patch(
            ConformanceReportController.updateCriterion.url({
                report: reportId,
                criterion: criterion.id,
            }),
            {
                preserveScroll: true,
                onSuccess: () => setSaved(true),
                onError: () => {
                    requestAnimationFrame(() => {
                        formRef.current
                            ?.querySelector<HTMLElement>(
                                '[aria-invalid="true"]',
                            )
                            ?.focus();
                    });
                },
            },
        );
    }

    return (
        <tr className="align-top">
            <th scope="row" className="px-4 py-4 font-medium">
                <span className="block">
                    {criterion.criterion} ({criterion.level})
                </span>
                <span className="mt-1 block font-normal text-muted-foreground">
                    {criterion.title}
                </span>
            </th>
            <td className="px-4 py-4">
                <span>
                    {criterion.issue_count} active issue
                    {criterion.issue_count === 1 ? '' : 's'}
                </span>
                <span className="block text-muted-foreground">
                    {criterion.affected_page_count} affected page
                    {criterion.affected_page_count === 1 ? '' : 's'}
                </span>
            </td>
            <td className="min-w-52 px-4 py-4">
                {canEdit ? (
                    <form
                        ref={formRef}
                        action={ConformanceReportController.updateCriterion.url(
                            {
                                report: reportId,
                                criterion: criterion.id,
                            },
                        )}
                        method="post"
                        onSubmit={submit}
                        className="flex flex-col gap-3"
                    >
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor={statusId}>
                                Conformance for WCAG {criterion.criterion}{' '}
                                <span className="text-sm font-normal text-muted-foreground">
                                    (required)
                                </span>
                            </Label>
                            <Select
                                name="conformance"
                                required
                                value={form.data.conformance}
                                onValueChange={(value) => {
                                    form.setData('conformance', value);
                                    setSaved(false);
                                }}
                            >
                                <SelectTrigger
                                    id={statusId}
                                    aria-invalid={Boolean(
                                        form.errors.conformance,
                                    )}
                                    aria-describedby={
                                        form.errors.conformance
                                            ? statusErrorId
                                            : undefined
                                    }
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {options.map((option) => (
                                        <SelectItem
                                            key={option.value}
                                            value={option.value}
                                        >
                                            {option.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {form.errors.conformance && (
                                <p
                                    id={statusErrorId}
                                    className="text-sm text-[#d0000a] dark:text-destructive"
                                >
                                    {form.errors.conformance}
                                </p>
                            )}
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor={remarksId}>
                                Remarks for WCAG {criterion.criterion}
                            </Label>
                            <Textarea
                                id={remarksId}
                                name="remarks"
                                value={form.data.remarks}
                                onChange={(event) => {
                                    form.setData('remarks', event.target.value);
                                    setSaved(false);
                                }}
                                maxLength={5000}
                                aria-invalid={Boolean(form.errors.remarks)}
                                aria-describedby={
                                    form.errors.remarks
                                        ? remarksErrorId
                                        : undefined
                                }
                                rows={4}
                            />
                            {form.errors.remarks && (
                                <p
                                    id={remarksErrorId}
                                    className="text-sm text-[#d0000a] dark:text-destructive"
                                >
                                    {form.errors.remarks}
                                </p>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                            <Button
                                type="submit"
                                size="sm"
                                disabled={form.processing}
                            >
                                {form.processing ? 'Saving…' : 'Save response'}
                            </Button>
                            <span
                                role="status"
                                aria-live="polite"
                                aria-atomic="true"
                                className="text-sm text-muted-foreground"
                            >
                                {form.processing && isTakingLong
                                    ? 'Saving response…'
                                    : saved
                                      ? 'Response saved.'
                                      : Object.keys(form.errors).length > 0
                                        ? 'Please review the highlighted response fields.'
                                        : ''}
                            </span>
                        </div>
                    </form>
                ) : (
                    <div>
                        <p className="font-medium">
                            {formatConformance(criterion.conformance)}
                        </p>
                        {criterion.remarks && (
                            <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                                {criterion.remarks}
                            </p>
                        )}
                    </div>
                )}
                {criterion.auto_suggested && (
                    <p className="mt-2 text-sm text-muted-foreground">
                        Draft suggestion; human review required.
                    </p>
                )}
            </td>
        </tr>
    );
}

export default function Show({
    report,
    conformanceOptions,
    canEdit,
    canPublish,
    canManageShareLinks,
    canCreateShareLink,
    shareLinks,
    shareUrl,
    defaultExpiryDate,
}: {
    report: ConformanceReport;
    conformanceOptions: ConformanceOption[];
    canEdit: boolean;
    canPublish: boolean;
    canManageShareLinks: boolean;
    canCreateShareLink: boolean;
    shareLinks: ShareLinkSummary[];
    shareUrl: string | null;
    defaultExpiryDate: string;
}) {
    const pageHeadingRef = useRef<HTMLHeadingElement>(null);
    const [publishStatus, setPublishStatus] = useState('');
    const [publishStatusIsError, setPublishStatusIsError] = useState(false);
    const [isPublishingLong, setIsPublishingLong] = useState(false);
    const publishForm = useForm({});
    const exportHtmlUrl = ConformanceReportController.exportMethod.url({
        report: report.id,
        format: 'html',
    });
    const exportPdfUrl = ConformanceReportController.exportMethod.url({
        report: report.id,
        format: 'pdf',
    });

    useEffect(() => {
        pageHeadingRef.current?.focus();
    }, [report.id, report.status, canPublish]);

    useEffect(() => {
        if (!publishForm.processing) {
            return;
        }

        const timeout = window.setTimeout(
            () => setIsPublishingLong(true),
            2000,
        );

        return () => window.clearTimeout(timeout);
    }, [publishForm.processing]);

    function publish(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (
            window.confirm(
                'Publish this report? Published reports can no longer be edited.',
            )
        ) {
            setIsPublishingLong(false);
            setPublishStatus('');
            setPublishStatusIsError(false);
            publishForm.post(
                ConformanceReportController.publish.url({ report: report.id }),
                {
                    onSuccess: () => {
                        setPublishStatus('Report published.');
                        setPublishStatusIsError(false);
                    },
                    onError: (errors) => {
                        setPublishStatus(
                            Object.values(errors).join(' ') ||
                                'The report could not be published. Please try again.',
                        );
                        setPublishStatusIsError(true);
                    },
                },
            );
        }
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs(report)}>
            <Head
                title={`${report.product_name} — Accessibility Conformance Report`}
            />

            <div className="flex flex-col gap-6 p-6">
                <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                        <h1
                            ref={pageHeadingRef}
                            tabIndex={-1}
                            className="text-2xl font-bold"
                        >
                            Accessibility Conformance Report
                        </h1>
                        <p className="mt-2 text-sm text-muted-foreground">
                            WCAG 2.2 Level A and AA · {report.product_name}
                            {report.product_version
                                ? `, version ${report.product_version}`
                                : ''}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Badge
                            variant={
                                report.status === 'published'
                                    ? 'default'
                                    : 'secondary'
                            }
                        >
                            {report.status === 'published'
                                ? 'Published'
                                : 'Draft'}
                        </Badge>
                        <Button variant="outline" asChild>
                            <a href={exportHtmlUrl}>Download HTML report</a>
                        </Button>
                        <Button variant="outline" asChild>
                            <a href={exportPdfUrl}>
                                Download tagged PDF report
                            </a>
                        </Button>
                    </div>
                </header>
                <p
                    role="status"
                    aria-live="polite"
                    aria-atomic="true"
                    className={
                        publishStatusIsError
                            ? 'text-sm text-[#d0000a] dark:text-destructive'
                            : 'text-sm text-muted-foreground'
                    }
                >
                    {publishForm.processing && isPublishingLong
                        ? 'Publishing report…'
                        : publishStatus}
                </p>

                <aside
                    aria-labelledby="review-warning-heading"
                    className="rounded-lg border border-amber-700/40 bg-amber-50 p-4 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"
                >
                    <h2 id="review-warning-heading" className="font-semibold">
                        Human review is required
                    </h2>
                    <p className="mt-1 text-sm">
                        Automated findings are evidence, not proof of
                        conformance. Review every criterion, add evaluation
                        details, and verify this report before sharing it
                        externally.
                    </p>
                </aside>

                {canManageShareLinks && (
                    <ShareLinkManager
                        reportType="conformance"
                        reportId={report.id}
                        canCreate={canCreateShareLink}
                        links={shareLinks}
                        shareUrl={shareUrl}
                        defaultExpiryDate={defaultExpiryDate}
                    />
                )}

                <section
                    aria-labelledby="report-details-heading"
                    className="rounded-lg border p-5"
                >
                    <h2
                        id="report-details-heading"
                        className="text-lg font-semibold"
                    >
                        Report details
                    </h2>
                    <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                            <dt className="text-sm text-muted-foreground">
                                Product or service
                            </dt>
                            <dd className="font-medium">
                                {report.product_name}
                                {report.product_version
                                    ? ` (${report.product_version})`
                                    : ''}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-sm text-muted-foreground">
                                Property
                            </dt>
                            <dd className="font-medium">
                                {report.property.name}
                            </dd>
                            <dd className="text-sm break-all text-muted-foreground">
                                {report.property.base_url}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-sm text-muted-foreground">
                                Evaluation date
                            </dt>
                            <dd className="font-medium">
                                {report.evaluation_date}
                            </dd>
                        </div>
                        <div className="sm:col-span-2 lg:col-span-3">
                            <dt className="text-sm text-muted-foreground">
                                Evaluation methods
                            </dt>
                            <dd>
                                <ul className="mt-1 list-inside list-disc">
                                    {report.evaluation_methods.map(
                                        (method, index) => (
                                            <li key={`${method}-${index}`}>
                                                {method}
                                            </li>
                                        ),
                                    )}
                                </ul>
                            </dd>
                        </div>
                        {report.published_at && (
                            <div>
                                <dt className="text-sm text-muted-foreground">
                                    Published
                                </dt>
                                <dd className="font-medium">
                                    {new Date(
                                        report.published_at,
                                    ).toLocaleString()}
                                </dd>
                            </div>
                        )}
                    </dl>
                </section>

                <section
                    aria-labelledby="criteria-heading"
                    className="flex flex-col gap-4"
                >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <h2
                                id="criteria-heading"
                                className="text-lg font-semibold"
                            >
                                WCAG 2.2 conformance criteria
                            </h2>
                            <p
                                id="criteria-help"
                                className="mt-1 text-sm text-muted-foreground"
                            >
                                Review the evidence and provide an outcome and
                                remarks for each criterion.
                            </p>
                        </div>
                        {canPublish && (
                            <form
                                action={ConformanceReportController.publish.url(
                                    { report: report.id },
                                )}
                                method="post"
                                onSubmit={publish}
                            >
                                <Button
                                    type="submit"
                                    disabled={publishForm.processing}
                                >
                                    {publishForm.processing
                                        ? 'Publishing…'
                                        : 'Publish report'}
                                </Button>
                            </form>
                        )}
                    </div>

                    <p className="text-sm text-muted-foreground">
                        Scroll horizontally to review all criteria and response
                        fields.
                    </p>
                    <div
                        role="region"
                        aria-label="Scrollable WCAG criteria table"
                        aria-describedby="criteria-help"
                        tabIndex={0}
                        className="overflow-x-auto rounded-lg border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                        <table className="w-full min-w-[64rem] text-left text-sm">
                            <caption className="sr-only">
                                WCAG 2.2 Level A and AA criteria with automated
                                evidence and conformance responses
                            </caption>
                            <thead className="border-b bg-muted/50">
                                <tr>
                                    <th
                                        scope="col"
                                        className="px-4 py-3 font-medium"
                                    >
                                        Success criterion
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-4 py-3 font-medium"
                                    >
                                        Automated evidence
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-4 py-3 font-medium"
                                    >
                                        Conformance and remarks
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {report.criteria.map((criterion) => (
                                    <CriterionRow
                                        key={criterion.id}
                                        reportId={report.id}
                                        criterion={criterion}
                                        options={conformanceOptions}
                                        canEdit={canEdit}
                                    />
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>

                <p className="text-sm text-muted-foreground">
                    This ACR-style report is not an independent certification
                    and does not replace a complete human accessibility
                    evaluation.
                </p>
            </div>
        </AppLayout>
    );
}
