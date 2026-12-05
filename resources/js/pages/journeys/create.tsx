import { Head } from '@inertiajs/react';
import JourneyForm, { newJourneyStep } from '@/components/journey-form';
import AppLayout from '@/layouts/app-layout';
import type { BreadcrumbItem } from '@/types';
import type { JourneyProperty } from '@/types/journey';

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Journeys', href: '/journeys' },
    { title: 'New Journey', href: '/journeys/create' },
];

export default function Create({
    properties,
}: {
    properties: JourneyProperty[];
}) {
    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="New Journey" />
            <div className="flex flex-col gap-6 p-6">
                <h1 className="mb-4 text-2xl font-bold">New Journey</h1>
                <JourneyForm
                    properties={properties}
                    initialData={{
                        name: '',
                        property_id: '',
                        description: '',
                        steps: [newJourneyStep()],
                        actions_acknowledged: false,
                    }}
                    method="post"
                    url="/journeys"
                    submitLabel="Create journey"
                />
            </div>
        </AppLayout>
    );
}
