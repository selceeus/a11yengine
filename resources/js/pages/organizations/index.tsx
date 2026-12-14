import { Form, Head, Link, router } from '@inertiajs/react';
import { useRef, useState } from 'react';
import * as OrganizationController from '@/actions/App/Http/Controllers/OrganizationController';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import AppLayout from '@/layouts/app-layout';
import type { BreadcrumbItem } from '@/types';

type Organization = {
    id: number;
    name: string;
    domain: string | null;
    status: string;
    properties_count: number;
};

const breadcrumbs: BreadcrumbItem[] = [
    { title: 'Organizations', href: OrganizationController.index().url },
];

export default function Index({
    organizations,
    filters = {},
    canCreateOrganization,
}: {
    organizations: Organization[];
    filters?: { search?: string };
    canCreateOrganization: boolean;
}) {
    const [createOpen, setCreateOpen] = useState(false);
    const contentRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const primaryTriggerRef = useRef<HTMLButtonElement>(null);

    function search(value: string) {
        router.get(
            OrganizationController.index().url,
            value ? { search: value } : {},
            { preserveState: true, replace: true },
        );
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title="Organizations" />

            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <div className="flex flex-col gap-6 p-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <h1 className="mb-4 text-2xl font-bold">
                            Organizations
                        </h1>
                        {canCreateOrganization && (
                            <DialogTrigger asChild>
                                <Button
                                    ref={primaryTriggerRef}
                                    onClick={(event) => {
                                        triggerRef.current =
                                            event.currentTarget;
                                    }}
                                >
                                    Add organization
                                </Button>
                            </DialogTrigger>
                        )}
                    </div>

                    <Input
                        type="search"
                        className="w-64"
                        placeholder="Search organizations…"
                        defaultValue={filters.search ?? ''}
                        onChange={(e) => search(e.target.value)}
                        aria-label="Search organizations"
                    />

                    <div className="rounded border">
                        <table className="data-table w-full text-sm">
                            <thead className="border-b bg-muted/50">
                                <tr className="text-xs text-muted-foreground">
                                    <th className="px-4 py-3 text-left font-medium">
                                        Name
                                    </th>
                                    <th className="px-4 py-3 text-left font-medium">
                                        Domain
                                    </th>
                                    <th className="px-4 py-3 text-left font-medium">
                                        Status
                                    </th>
                                    <th className="px-4 py-3 text-left font-medium">
                                        Properties
                                    </th>
                                    <th className="px-4 py-3">
                                        <span className="sr-only">Actions</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {organizations.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={5}
                                            className="px-4 py-10 text-center text-sm text-muted-foreground"
                                        >
                                            No organizations yet.
                                            {canCreateOrganization && (
                                                <>
                                                    {' '}
                                                    <DialogTrigger asChild>
                                                        <button
                                                            type="button"
                                                            className="text-primary underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2"
                                                            onClick={(
                                                                event,
                                                            ) => {
                                                                triggerRef.current =
                                                                    event.currentTarget;
                                                            }}
                                                        >
                                                            Add one
                                                        </button>
                                                    </DialogTrigger>
                                                    .
                                                </>
                                            )}
                                        </td>
                                    </tr>
                                ) : (
                                    organizations.map((org) => (
                                        <tr
                                            key={org.id}
                                            className="transition-colors hover:bg-muted/30"
                                        >
                                            <td className="px-4 py-3 font-medium">
                                                {org.name}
                                            </td>
                                            <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                                                {org.domain ?? '—'}
                                            </td>
                                            <td className="px-4 py-3 text-muted-foreground capitalize">
                                                {org.status}
                                            </td>
                                            <td className="px-4 py-3 text-muted-foreground">
                                                {org.properties_count}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <Link
                                                    href={
                                                        OrganizationController.show(
                                                            org.id,
                                                        ).url
                                                    }
                                                    className="text-sm text-primary hover:underline"
                                                >
                                                    View
                                                </Link>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
                <DialogContent
                    ref={contentRef}
                    className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md"
                    onCloseAutoFocus={(event) => {
                        const focusTarget = triggerRef.current?.isConnected
                            ? triggerRef.current
                            : primaryTriggerRef.current;
                        if (focusTarget?.isConnected) {
                            event.preventDefault();
                            focusTarget.focus();
                        }
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>Add organization</DialogTitle>
                        <DialogDescription>
                            Create a new organization.
                        </DialogDescription>
                    </DialogHeader>
                    <Form
                        {...OrganizationController.store.form()}
                        className="space-y-5"
                        onSuccess={() => setCreateOpen(false)}
                        onError={() => {
                            requestAnimationFrame(() =>
                                contentRef.current
                                    ?.querySelector<HTMLElement>(
                                        '[aria-invalid="true"]',
                                    )
                                    ?.focus(),
                            );
                        }}
                    >
                        {({ errors, processing, clearErrors }) => (
                            <>
                                <div className="grid gap-2">
                                    <Label htmlFor="organization-name">
                                        Name (required)
                                    </Label>
                                    <Input
                                        id="organization-name"
                                        name="name"
                                        placeholder="e.g. Acme Corp"
                                        required
                                        aria-invalid={
                                            errors.name ? true : undefined
                                        }
                                        aria-describedby={
                                            errors.name
                                                ? 'organization-name-error'
                                                : undefined
                                        }
                                        onChange={() => clearErrors('name')}
                                    />
                                    <InputError
                                        id="organization-name-error"
                                        message={errors.name}
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="organization-domain">
                                        Domain (optional)
                                    </Label>
                                    <Input
                                        id="organization-domain"
                                        name="domain"
                                        placeholder="e.g. acme.com"
                                        aria-invalid={
                                            errors.domain ? true : undefined
                                        }
                                        aria-describedby={
                                            errors.domain
                                                ? 'organization-domain-error'
                                                : undefined
                                        }
                                        onChange={() => clearErrors('domain')}
                                    />
                                    <InputError
                                        id="organization-domain-error"
                                        message={errors.domain}
                                    />
                                </div>
                                <div className="flex flex-wrap justify-end gap-2">
                                    <DialogClose asChild>
                                        <Button type="button" variant="outline">
                                            Cancel
                                        </Button>
                                    </DialogClose>
                                    <Button type="submit" disabled={processing}>
                                        {processing
                                            ? 'Saving…'
                                            : 'Add organization'}
                                    </Button>
                                </div>
                            </>
                        )}
                    </Form>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}
