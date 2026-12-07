import { Head, Link, useForm, usePage } from '@inertiajs/react';
import * as OrganizationController from '@/actions/App/Http/Controllers/OrganizationController';
import * as PropertyController from '@/actions/App/Http/Controllers/PropertyController';
import { IssueSeverityChart } from '@/components/charts/IssueSeverityChart';
import { ScanActivityChart } from '@/components/charts/ScanActivityChart';
import { OrgRiskTrendsChart } from '@/components/charts/OrgRiskTrendsChart';
import { TopAtRiskPropertiesBarChart } from '@/components/charts/TopAtRiskPropertiesBarChart';
import { StatCard } from '@/components/StatCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import AppLayout from '@/layouts/app-layout';
import type { Auth, BreadcrumbItem } from '@/types';

type Property = {
    id: number;
    name: string;
    base_url: string;
    status: string;
};

type RecentScan = {
    id: number;
    property_name: string;
    status: string;
    created_at: string;
};

type OrgStats = {
    open_issue_count: number;
    latest_scan_date: string | null;
    risk_score: number | null;
};

type Organization = {
    id: number;
    name: string;
    domain: string | null;
    status: string;
    properties: Property[];
};

export default function Show({
    organization,
    stats,
    recentScans,
}: {
    organization: Organization;
    stats: OrgStats;
    recentScans: RecentScan[];
}) {
    const { delete: destroy, processing } = useForm();
    const { auth } = usePage().props as { auth: Auth };

    const breadcrumbs: BreadcrumbItem[] = [
        { title: 'Organizations', href: OrganizationController.index().url },
        {
            title: organization.name,
            href: OrganizationController.show(organization.id).url,
        },
    ];

    function handleDelete() {
        if (!confirm(`Delete "${organization.name}"? This cannot be undone.`))
            return;
        destroy(OrganizationController.destroy(organization.id).url);
    }

    return (
        <AppLayout breadcrumbs={breadcrumbs}>
            <Head title={organization.name} />

            <div className="flex flex-col gap-6 p-6">
                {/* Header */}
                <div className="flex items-start justify-between">
                    <div className="space-y-1">
                        <h1 className="mb-4 text-2xl font-bold">
                            {organization.name}
                        </h1>
                        {organization.domain && (
                            <p className="text-sm">{organization.domain}</p>
                        )}
                    </div>

                    <div className="flex items-center gap-2">
                        <Button variant="outline" asChild>
                            <Link
                                href={
                                    OrganizationController.edit(organization.id)
                                        .url
                                }
                            >
                                Edit
                            </Link>
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={handleDelete}
                            disabled={processing}
                        >
                            Delete
                        </Button>
                    </div>
                </div>

                {/* Meta stats */}
                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <StatCard
                        label="Status"
                        value={organization.status}
                        capitalize
                    />
                    <StatCard
                        label="Properties"
                        value={String(organization.properties.length)}
                    />
                    <StatCard
                        label="Open Issues"
                        value={String(stats.open_issue_count)}
                    />
                    <StatCard
                        label="Risk Score"
                        value={
                            stats.risk_score !== null
                                ? String(stats.risk_score)
                                : '—'
                        }
                    />
                </dl>

                {/* Charts grid */}
                {auth.agencyId && (
                    <div className="grid gap-4 md:grid-cols-2">
                        <Card>
                            <CardHeader>
                                <CardTitle as="h2">
                                    Issues by Severity
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <IssueSeverityChart
                                    agencyId={auth.agencyId}
                                    organizationId={organization.id}
                                />
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader>
                                <CardTitle as="h2">Scan Activity</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <ScanActivityChart
                                    agencyId={auth.agencyId}
                                    organizationId={organization.id}
                                />
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader>
                                <CardTitle as="h2">Risk Trends</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <OrgRiskTrendsChart
                                    agencyId={auth.agencyId}
                                    organizationId={organization.id}
                                />
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader>
                                <CardTitle as="h2">
                                    Top At-Risk Properties
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <TopAtRiskPropertiesBarChart
                                    agencyId={auth.agencyId}
                                    organizationId={organization.id}
                                />
                            </CardContent>
                        </Card>
                    </div>
                )}

                {/* Recent scans */}
                {recentScans.length > 0 && (
                    <div>
                        <h2 className="mb-4 text-sm">Recent Scans</h2>
                        <div className="rounded border">
                            <table className="data-table w-full text-sm">
                                <caption className="sr-only">
                                    Recent scans for this organization
                                </caption>
                                <thead className="border-b bg-muted/50">
                                    <tr className="text-xs text-muted-foreground">
                                        <th
                                            scope="col"
                                            className="px-4 py-3 text-left font-medium"
                                        >
                                            Property
                                        </th>
                                        <th
                                            scope="col"
                                            className="px-4 py-3 text-left font-medium"
                                        >
                                            Status
                                        </th>
                                        <th
                                            scope="col"
                                            className="px-4 py-3 text-left font-medium"
                                        >
                                            Date
                                        </th>
                                        <th scope="col" className="px-4 py-3">
                                            <span className="sr-only">
                                                Actions
                                            </span>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {recentScans.map((scan) => (
                                        <tr
                                            key={scan.id}
                                            className="transition-colors hover:bg-muted/30"
                                        >
                                            <th
                                                scope="row"
                                                className="px-4 py-3 text-left font-medium"
                                            >
                                                {scan.property_name}
                                            </th>
                                            <td className="px-4 py-3 text-muted-foreground capitalize">
                                                {scan.status}
                                            </td>
                                            <td className="px-4 py-3 text-muted-foreground">
                                                {new Date(
                                                    scan.created_at,
                                                ).toLocaleDateString()}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <Link
                                                    href={`/scans/${scan.id}`}
                                                    className="text-sm text-primary hover:underline"
                                                >
                                                    View
                                                </Link>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Properties table */}
                <div>
                    <div className="mb-3 flex items-center justify-between">
                        <h2 className="mb-4 text-sm">Properties</h2>
                        <Button variant="outline" size="sm" asChild>
                            <Link href={PropertyController.create().url}>
                                Add property
                            </Link>
                        </Button>
                    </div>

                    <div className="rounded border">
                        <table className="data-table w-full text-sm">
                            <caption className="sr-only">
                                Properties in this organization
                            </caption>
                            <thead className="border-b bg-muted/50">
                                <tr className="text-xs text-muted-foreground">
                                    <th
                                        scope="col"
                                        className="px-4 py-3 text-left font-medium"
                                    >
                                        Name
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-4 py-3 text-left font-medium"
                                    >
                                        URL
                                    </th>
                                    <th
                                        scope="col"
                                        className="px-4 py-3 text-left font-medium"
                                    >
                                        Status
                                    </th>
                                    <th scope="col" className="px-4 py-3">
                                        <span className="sr-only">Actions</span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {organization.properties.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={4}
                                            className="px-4 py-8 text-center text-sm text-muted-foreground"
                                        >
                                            No properties yet.
                                        </td>
                                    </tr>
                                ) : (
                                    organization.properties.map((property) => (
                                        <tr
                                            key={property.id}
                                            className="transition-colors hover:bg-muted/30"
                                        >
                                            <th
                                                scope="row"
                                                className="px-4 py-3 text-left font-medium"
                                            >
                                                {property.name}
                                            </th>
                                            <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                                                <a
                                                    href={property.base_url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="hover:underline"
                                                >
                                                    {property.base_url}
                                                </a>
                                            </td>
                                            <td className="px-4 py-3 text-muted-foreground capitalize">
                                                {property.status}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <Link
                                                    href={
                                                        PropertyController.show(
                                                            property.id,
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
            </div>
        </AppLayout>
    );
}
