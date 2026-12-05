import { Head, useForm } from '@inertiajs/react';
import { useLayoutEffect, useRef, useState } from 'react';
import ScanController from '@/actions/App/Http/Controllers/ScanController';
import JourneyForm from '@/components/journey-form';
import JourneyReview from '@/components/journey-review';
import { Button } from '@/components/ui/button';
import AppLayout from '@/layouts/app-layout';
import type { BreadcrumbItem } from '@/types';
import type { Journey, JourneyProperty, JourneySummary } from '@/types/journey';

export default function Edit({
    journey,
    journeySummary,
    properties,
}: {
    journey: Journey;
    journeySummary: JourneySummary;
    properties: JourneyProperty[];
}) {
    const formRef = useRef<HTMLFormElement>(null);
    const [errorAttempt, setErrorAttempt] = useState(0);
    const { data, setData, post, processing, errors } = useForm({
        property_id: journey.property_id,
        scan_journey_id: journey.id,
        journey_fingerprint: journeySummary.fingerprint,
        actions_acknowledged: false,
    });

    useLayoutEffect(() => {
        if (errorAttempt > 0) {
            formRef.current
                ?.querySelector<HTMLElement>(
                    '[aria-invalid="true"], [role="alert"]',
                )
                ?.focus();
        }
    }, [errorAttempt]);

    function testSavedJourney(event: React.FormEvent) {
        event.preventDefault();
        post(ScanController.store().url, {
            onError: () => setErrorAttempt((attempt) => attempt + 1),
        });
    }

    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Journeys', href: '/journeys' },
        { title: journey.name, href: `/journeys/${journey.id}/edit` },
    ];

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`Edit: ${journey.name}`} />
            <div className="flex flex-col gap-6 p-6">
                <h1 className="mb-4 text-2xl font-bold">Edit Journey</h1>
                <JourneyForm
                    properties={properties}
                    initialData={{
                        name: journey.name,
                        property_id:
                            journey.property_id !== null
                                ? String(journey.property_id)
                                : '',
                        description: journey.description ?? '',
                        steps: journey.steps
                            .slice()
                            .sort((a, b) => a.position - b.position)
                            .map((step) => ({
                                id: step.id,
                                label: step.label,
                                url: step.url ?? '',
                                action: step.action,
                                selector: step.selector ?? '',
                                value: '',
                                clear_value: false,
                                is_sensitive: step.is_sensitive,
                                audit_after: step.audit_after,
                                timeout_ms: step.timeout_ms,
                                has_saved_value: step.has_value,
                                saved_action: step.action,
                            })),
                        actions_acknowledged: false,
                    }}
                    method="patch"
                    url={`/journeys/${journey.id}`}
                    submitLabel="Save changes"
                />
                <section
                    className="max-w-2xl space-y-3"
                    aria-labelledby="test-journey-heading"
                >
                    <h2
                        id="test-journey-heading"
                        className="text-lg font-semibold"
                    >
                        Test saved journey
                    </h2>
                    <p className="text-sm text-muted-foreground">
                        This queues a normal scan using the saved steps. Unsaved
                        edits above are not included.
                    </p>
                    <form
                        ref={formRef}
                        onSubmit={testSavedJourney}
                        className="space-y-3"
                    >
                        <JourneyReview
                            journey={journeySummary}
                            acknowledged={data.actions_acknowledged}
                            onAcknowledgedChange={(value) =>
                                setData('actions_acknowledged', value)
                            }
                            error={errors.actions_acknowledged}
                        />
                        {(errors.scan_journey_id || errors.property_id) && (
                            <p
                                role="alert"
                                tabIndex={-1}
                                className="text-sm text-destructive"
                            >
                                {errors.scan_journey_id ?? errors.property_id}
                            </p>
                        )}
                        <Button
                            type="submit"
                            disabled={
                                processing ||
                                (journeySummary.has_actions &&
                                    !journeySummary.actions_approved)
                            }
                        >
                            {processing ? 'Starting…' : 'Test saved journey'}
                        </Button>
                    </form>
                </section>
            </div>
        </AppLayout>
    );
}
