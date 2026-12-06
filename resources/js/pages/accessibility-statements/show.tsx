import { Head, Link, useForm } from '@inertiajs/react';
import { useRef, useState, type FormEvent } from 'react';
import AccessibilityStatementController from '@/actions/App/Http/Controllers/AccessibilityStatementController';
import * as PropertyController from '@/actions/App/Http/Controllers/PropertyController';
import InputError from '@/components/input-error';
import {
    ShareLinkManager,
    type ShareLinkSummary,
} from '@/components/share-link-manager';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useClipboard } from '@/hooks/use-clipboard';
import AppLayout from '@/layouts/app-layout';
import type { BreadcrumbItem } from '@/types';

type StatementFields = {
    commitment: string;
    known_limitations: string;
    feedback_email: string;
    feedback_url: string;
    assessment_approach: string;
    assessment_date: string;
};

type Statement = StatementFields & { id: number };
type Property = { id: number; name: string; base_url: string };
type Assessment = {
    status: 'undetermined' | 'not_fully_conformant' | 'fully_conformant';
    description: string;
    evaluation_date: string | null;
};

export default function Show({
    property,
    statement,
    draft,
    assessment,
    htmlSnippet,
    shareLinks,
    shareUrl,
    defaultExpiryDate,
}: {
    property: Property;
    statement: Statement | null;
    draft: StatementFields | null;
    assessment: Assessment;
    htmlSnippet: string | null;
    shareLinks: ShareLinkSummary[];
    shareUrl: string | null;
    defaultExpiryDate: string;
}) {
    const initialValues = statement ?? draft;
    if (!initialValues) {
        throw new Error('Statement form data is missing.');
    }

    const form = useForm<StatementFields>({
        commitment: initialValues.commitment,
        known_limitations: initialValues.known_limitations,
        feedback_email: initialValues.feedback_email,
        feedback_url: initialValues.feedback_url,
        assessment_approach: initialValues.assessment_approach,
        assessment_date: initialValues.assessment_date,
    });
    const formRef = useRef<HTMLFormElement>(null);
    const [saveStatus, setSaveStatus] = useState('');
    const [copyStatus, setCopyStatus] = useState('');
    const [, copy] = useClipboard();
    const limitationLength = Array.from(form.data.known_limitations).length;
    const breadcrumbs: BreadcrumbItem[] = [
        {
            title: property.name,
            href: PropertyController.show.url({ property: property.id }),
        },
        {
            title: 'Accessibility statement',
            href: AccessibilityStatementController.show.url({
                property: property.id,
            }),
        },
    ];

    function updateField(field: keyof StatementFields, value: string) {
        form.setData(field, value);
        setSaveStatus('');
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setSaveStatus('');
        form.put(
            AccessibilityStatementController.update.url({
                property: property.id,
            }),
            {
                preserveScroll: true,
                onSuccess: () =>
                    setSaveStatus('Accessibility statement saved.'),
                onError: () => {
                    setSaveStatus(
                        'The statement was not saved. Correct the indicated fields.',
                    );
                    requestAnimationFrame(() =>
                        formRef.current
                            ?.querySelector<HTMLElement>(
                                '[aria-invalid="true"]',
                            )
                            ?.focus(),
                    );
                },
            },
        );
    }

    async function copySnippet() {
        if (htmlSnippet === null) {
            return;
        }

        const succeeded = await copy(htmlSnippet);
        setCopyStatus(
            succeeded
                ? 'HTML copied.'
                : 'HTML could not be copied. Select and copy the text instead.',
        );
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`${property.name} accessibility statement`} />
            <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 md:p-6">
                <header>
                    <Link
                        href={PropertyController.show.url({
                            property: property.id,
                        })}
                        className="text-sm break-words underline"
                    >
                        Back to {property.name}
                    </Link>
                    <h1 className="mt-3 text-2xl font-bold">
                        Accessibility statement
                    </h1>
                    <p className="mt-1 text-sm break-all text-muted-foreground">
                        {property.base_url}
                    </p>
                </header>

                <section
                    aria-labelledby="statement-conformance"
                    className="rounded-lg border bg-card p-5"
                >
                    <h2
                        id="statement-conformance"
                        className="text-lg font-semibold"
                    >
                        Current conformance status
                    </h2>
                    <p className="mt-2">Target: WCAG 2.2 Level AA.</p>
                    <p className="mt-1">{assessment.description}</p>
                    {assessment.evaluation_date && (
                        <p className="mt-1 text-sm text-muted-foreground">
                            Latest published ACR evaluation date:{' '}
                            <time dateTime={assessment.evaluation_date}>
                                {assessment.evaluation_date}
                            </time>
                        </p>
                    )}
                    <p className="mt-2 text-sm text-muted-foreground">
                        Status updates when the latest published WCAG 2.2 ACR
                        changes. Automated checks alone cannot establish
                        conformance.
                    </p>
                </section>

                <form
                    ref={formRef}
                    onSubmit={submit}
                    className="flex flex-col gap-5 rounded-lg border bg-card p-5"
                >
                    <h2 className="text-lg font-semibold">Statement content</h2>
                    <p className="text-sm text-muted-foreground">
                        All statement content is public when you share the
                        statement or publish its HTML.
                    </p>

                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="statement-commitment">
                            Commitment (required)
                        </Label>
                        <Textarea
                            id="statement-commitment"
                            value={form.data.commitment}
                            required
                            maxLength={5000}
                            rows={3}
                            aria-invalid={Boolean(form.errors.commitment)}
                            aria-describedby={
                                form.errors.commitment
                                    ? 'statement-commitment-error'
                                    : undefined
                            }
                            onChange={(event) =>
                                updateField('commitment', event.target.value)
                            }
                        />
                        <InputError
                            id="statement-commitment-error"
                            message={form.errors.commitment}
                        />
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="statement-limitations">
                            Known limitations
                        </Label>
                        <Textarea
                            id="statement-limitations"
                            value={form.data.known_limitations}
                            rows={5}
                            aria-invalid={
                                Boolean(form.errors.known_limitations) ||
                                limitationLength > 20000
                            }
                            aria-describedby={
                                form.errors.known_limitations
                                    ? 'statement-limitations-help statement-limitations-error'
                                    : 'statement-limitations-help'
                            }
                            onChange={(event) =>
                                updateField(
                                    'known_limitations',
                                    event.target.value,
                                )
                            }
                        />
                        <p
                            id="statement-limitations-help"
                            className="text-sm text-muted-foreground"
                        >
                            Enter one limitation per line. Review suggested
                            active critical and serious issues before
                            publishing. The limit is 20,000 characters.
                            {limitationLength > 20000 &&
                                ' The current text exceeds this limit; shorten it before saving.'}
                        </p>
                        <InputError
                            id="statement-limitations-error"
                            message={form.errors.known_limitations}
                        />
                    </div>

                    <fieldset className="flex flex-col gap-4">
                        <legend className="font-medium">
                            Feedback contact
                        </legend>
                        <p
                            id="statement-feedback-help"
                            className="text-sm text-muted-foreground"
                        >
                            Provide an email address, an HTTP or HTTPS feedback
                            form URL, or both. These details will be public.
                        </p>
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="statement-feedback-email">
                                Feedback email address
                            </Label>
                            <Input
                                id="statement-feedback-email"
                                type="email"
                                maxLength={254}
                                value={form.data.feedback_email}
                                aria-invalid={Boolean(
                                    form.errors.feedback_email,
                                )}
                                aria-describedby={
                                    form.errors.feedback_email
                                        ? 'statement-feedback-help statement-feedback-email-error'
                                        : 'statement-feedback-help'
                                }
                                onChange={(event) =>
                                    updateField(
                                        'feedback_email',
                                        event.target.value,
                                    )
                                }
                            />
                            <InputError
                                id="statement-feedback-email-error"
                                message={form.errors.feedback_email}
                            />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="statement-feedback-url">
                                Feedback form URL
                            </Label>
                            <Input
                                id="statement-feedback-url"
                                type="url"
                                maxLength={2048}
                                value={form.data.feedback_url}
                                aria-invalid={Boolean(form.errors.feedback_url)}
                                aria-describedby={
                                    form.errors.feedback_url
                                        ? 'statement-feedback-help statement-feedback-url-error'
                                        : 'statement-feedback-help'
                                }
                                onChange={(event) =>
                                    updateField(
                                        'feedback_url',
                                        event.target.value,
                                    )
                                }
                            />
                            <InputError
                                id="statement-feedback-url-error"
                                message={form.errors.feedback_url}
                            />
                        </div>
                    </fieldset>

                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="statement-assessment">
                            Assessment approach (required)
                        </Label>
                        <Textarea
                            id="statement-assessment"
                            value={form.data.assessment_approach}
                            required
                            maxLength={5000}
                            rows={3}
                            aria-invalid={Boolean(
                                form.errors.assessment_approach,
                            )}
                            aria-describedby={
                                form.errors.assessment_approach
                                    ? 'statement-assessment-error'
                                    : undefined
                            }
                            onChange={(event) =>
                                updateField(
                                    'assessment_approach',
                                    event.target.value,
                                )
                            }
                        />
                        <InputError
                            id="statement-assessment-error"
                            message={form.errors.assessment_approach}
                        />
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="statement-assessment-date">
                            Assessment date (required)
                        </Label>
                        <Input
                            id="statement-assessment-date"
                            type="date"
                            value={form.data.assessment_date}
                            required
                            aria-invalid={Boolean(form.errors.assessment_date)}
                            aria-describedby={
                                form.errors.assessment_date
                                    ? 'statement-assessment-date-error'
                                    : undefined
                            }
                            onChange={(event) =>
                                updateField(
                                    'assessment_date',
                                    event.target.value,
                                )
                            }
                        />
                        <InputError
                            id="statement-assessment-date-error"
                            message={form.errors.assessment_date}
                        />
                    </div>

                    <div>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing ? 'Saving…' : 'Save statement'}
                        </Button>
                        <p
                            role="status"
                            aria-atomic="true"
                            className="mt-2 text-sm"
                        >
                            {form.processing
                                ? 'Saving accessibility statement…'
                                : saveStatus}
                        </p>
                    </div>
                </form>

                <section
                    aria-labelledby="statement-html"
                    className="rounded-lg border bg-card p-5"
                >
                    <h2 id="statement-html" className="text-lg font-semibold">
                        HTML snippet
                    </h2>
                    {htmlSnippet !== null ? (
                        <>
                            <p
                                id="statement-html-help"
                                className="mt-2 text-sm text-muted-foreground"
                            >
                                This snapshot reflects the saved statement and
                                latest published ACR. Save and copy it again
                                after changes.
                            </p>
                            <Label
                                htmlFor="statement-html-code"
                                className="mt-3"
                            >
                                Statement HTML
                            </Label>
                            <Textarea
                                id="statement-html-code"
                                className="mt-2 font-mono text-sm"
                                value={htmlSnippet}
                                readOnly
                                rows={10}
                                aria-describedby="statement-html-help"
                                onFocus={(event) =>
                                    event.currentTarget.select()
                                }
                            />
                            <Button
                                type="button"
                                variant="outline"
                                className="mt-3"
                                onClick={copySnippet}
                            >
                                Copy HTML
                            </Button>
                            <p
                                role="status"
                                aria-atomic="true"
                                className="mt-2 text-sm"
                            >
                                {copyStatus}
                            </p>
                        </>
                    ) : (
                        <p className="mt-2 text-sm text-muted-foreground">
                            Save the statement to generate its HTML snippet.
                        </p>
                    )}
                </section>

                {statement ? (
                    <ShareLinkManager
                        reportType="statement"
                        reportId={statement.id}
                        canCreate
                        links={shareLinks}
                        shareUrl={shareUrl}
                        defaultExpiryDate={defaultExpiryDate}
                    />
                ) : (
                    <p className="text-sm text-muted-foreground">
                        Save the statement before creating a public share link.
                    </p>
                )}
            </div>
        </AppLayout>
    );
}
