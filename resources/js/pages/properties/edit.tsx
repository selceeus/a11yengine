import { Form, Head, Link } from '@inertiajs/react';
import { useState } from 'react';
import * as PropertyController from '@/actions/App/Http/Controllers/PropertyController';
import InputError from '@/components/input-error';
import AuthenticationSettings from '@/components/properties/authentication-settings';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import AppLayout from '@/layouts/app-layout';
import type { BreadcrumbItem } from '@/types';

type Organization = {
    id: number;
    name: string;
};

type Industry = {
    value: string;
    label: string;
    risk: 'high' | 'medium' | 'low';
};

type Property = {
    id: number;
    name: string;
    base_url: string;
    industry: string | null;
    status: string;
    organization: Organization | null;
    scan_config: { wcag_version?: 'wcag21' | 'wcag22' } | null;
};

type AuthProfile = {
    id: number;
    name: string;
    type: 'basic' | 'header' | 'cookie' | 'form_login' | 'storage_state';
    is_active: boolean;
    config: Record<string, string | null>;
    credential_names: string[];
};

export default function Edit({
    property,
    organizations,
    industries,
    authProfiles,
}: {
    property: Property;
    organizations: Organization[];
    industries: Industry[];
    authProfiles: AuthProfile[];
}) {
    const [saveStatus, setSaveStatus] = useState('');
    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Properties', href: PropertyController.index().url },
        {
            title: property.name,
            href: PropertyController.show(property.id).url,
        },
        { title: 'Edit', href: PropertyController.edit(property.id).url },
    ];

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={`Edit — ${property.name}`} />

            <div className="flex flex-col gap-6 p-6">
                <h1 className="mb-4 text-2xl font-bold">Edit property</h1>

                <Tabs defaultValue="settings" className="max-w-4xl">
                    <TabsList aria-label="Property settings">
                        <TabsTrigger value="settings">General</TabsTrigger>
                        <TabsTrigger value="authentication">
                            Authentication
                        </TabsTrigger>
                    </TabsList>
                    <TabsContent value="settings" className="space-y-4">
                        <div className="max-w-lg rounded border bg-card p-6">
                            <Form
                                {...PropertyController.update.form(property.id)}
                                options={{
                                    preserveScroll: true,
                                    onStart: () =>
                                        setSaveStatus(
                                            'Saving property settings.',
                                        ),
                                    onSuccess: () =>
                                        setSaveStatus(
                                            'Property settings saved.',
                                        ),
                                    onError: () => {
                                        setSaveStatus('');
                                        requestAnimationFrame(() => {
                                            document
                                                .querySelector<HTMLElement>(
                                                    '#name[aria-invalid="true"], #base_url[aria-invalid="true"], #industry[aria-invalid="true"], #scan_config\\.wcag_version[aria-invalid="true"]',
                                                )
                                                ?.focus();
                                        });
                                    },
                                }}
                                className="space-y-5"
                            >
                                {({ errors, processing }) => (
                                    <>
                                        <p className="text-sm text-foreground">
                                            Fields marked{' '}
                                            <span aria-hidden="true">*</span>{' '}
                                            are required.
                                        </p>
                                        <div className="grid gap-2">
                                            <Label htmlFor="name">
                                                Property name{' '}
                                                <span aria-hidden="true">
                                                    *
                                                </span>
                                            </Label>
                                            <Input
                                                id="name"
                                                name="name"
                                                defaultValue={property.name}
                                                required
                                                aria-invalid={Boolean(
                                                    errors.name,
                                                )}
                                                aria-describedby={
                                                    errors.name
                                                        ? 'property-name-error'
                                                        : undefined
                                                }
                                                className="border-foreground/50 focus-visible:ring-foreground"
                                            />
                                            <InputError
                                                id="property-name-error"
                                                message={errors.name}
                                            />
                                        </div>

                                        <div className="grid gap-2">
                                            <Label htmlFor="base_url">
                                                Base URL{' '}
                                                <span aria-hidden="true">
                                                    *
                                                </span>
                                            </Label>
                                            <Input
                                                id="base_url"
                                                name="base_url"
                                                type="url"
                                                defaultValue={property.base_url}
                                                required
                                                aria-invalid={Boolean(
                                                    errors.base_url,
                                                )}
                                                aria-describedby={
                                                    errors.base_url
                                                        ? 'property-base-url-error'
                                                        : undefined
                                                }
                                                className="border-foreground/50 focus-visible:ring-foreground"
                                            />
                                            <InputError
                                                id="property-base-url-error"
                                                message={errors.base_url}
                                            />
                                        </div>

                                        <div className="grid gap-2">
                                            <Label htmlFor="industry">
                                                Industry{' '}
                                                <span aria-hidden="true">
                                                    *
                                                </span>
                                            </Label>
                                            <Select
                                                name="industry"
                                                defaultValue={
                                                    property.industry ??
                                                    undefined
                                                }
                                            >
                                                <SelectTrigger
                                                    id="industry"
                                                    aria-required="true"
                                                    aria-invalid={Boolean(
                                                        errors.industry,
                                                    )}
                                                    aria-describedby={
                                                        errors.industry
                                                            ? 'property-industry-error'
                                                            : undefined
                                                    }
                                                    className="border-foreground/50 focus-visible:ring-foreground"
                                                >
                                                    <SelectValue placeholder="Select an industry…" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {industries.map((ind) => (
                                                        <SelectItem
                                                            key={ind.value}
                                                            value={ind.value}
                                                        >
                                                            {ind.label}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                            <p className="text-xs text-foreground">
                                                Used to assess legal risk based
                                                on ADA lawsuit data for your
                                                sector.
                                            </p>
                                            <InputError
                                                id="property-industry-error"
                                                message={errors.industry}
                                            />
                                        </div>

                                        <div className="grid gap-2">
                                            <Label htmlFor="scan_config.wcag_version">
                                                WCAG standard
                                            </Label>
                                            <Select
                                                name="scan_config[wcag_version]"
                                                defaultValue={
                                                    property.scan_config
                                                        ?.wcag_version ??
                                                    'wcag22'
                                                }
                                            >
                                                <SelectTrigger
                                                    id="scan_config.wcag_version"
                                                    aria-describedby={
                                                        errors[
                                                            'scan_config.wcag_version'
                                                        ]
                                                            ? 'wcag-version-error'
                                                            : undefined
                                                    }
                                                    aria-invalid={Boolean(
                                                        errors[
                                                            'scan_config.wcag_version'
                                                        ],
                                                    )}
                                                    className="border-foreground/50 focus-visible:ring-foreground"
                                                >
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="wcag22">
                                                        WCAG 2.2 AA
                                                    </SelectItem>
                                                    <SelectItem value="wcag21">
                                                        WCAG 2.1 AA
                                                    </SelectItem>
                                                </SelectContent>
                                            </Select>
                                            <InputError
                                                id="wcag-version-error"
                                                message={
                                                    errors[
                                                        'scan_config.wcag_version'
                                                    ]
                                                }
                                            />
                                        </div>

                                        <div className="flex items-center gap-3">
                                            <Button
                                                type="submit"
                                                disabled={processing}
                                                className="focus-visible:ring-foreground"
                                            >
                                                {processing
                                                    ? 'Saving…'
                                                    : 'Save changes'}
                                            </Button>
                                            <Link
                                                href={
                                                    PropertyController.show(
                                                        property.id,
                                                    ).url
                                                }
                                                className="text-sm text-muted-foreground hover:text-foreground"
                                            >
                                                Cancel
                                            </Link>
                                        </div>
                                        <p
                                            role="status"
                                            aria-atomic="true"
                                            className="sr-only"
                                        >
                                            {saveStatus}
                                        </p>
                                    </>
                                )}
                            </Form>
                        </div>

                        {property.organization && (
                            <p className="max-w-lg text-xs text-foreground">
                                Organization:{' '}
                                <span className="font-medium">
                                    {property.organization.name}
                                </span>
                                . To move a property to a different
                                organization, delete it and recreate it.
                            </p>
                        )}
                    </TabsContent>
                    <TabsContent value="authentication">
                        <AuthenticationSettings
                            propertyId={property.id}
                            profiles={authProfiles}
                        />
                    </TabsContent>
                </Tabs>
            </div>
        </AppLayout>
    );
}
