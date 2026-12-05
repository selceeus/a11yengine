import { Head } from '@inertiajs/react';
import JourneyForm from '@/components/journey-form';
import AppLayout from '@/layouts/app-layout';
import type { BreadcrumbItem } from '@/types';
import type { Journey, JourneyProperty } from '@/types/journey';

export default function Edit({
    journey,
    properties,
}: {
    journey: Journey;
    properties: JourneyProperty[];
}) {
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
            </div>
        </AppLayout>
    );
}
