import { Link } from '@inertiajs/react';
import {
    BarChart2,
    BookOpen,
    CalendarClock,
    File,
    Building2,
    CircleAlert,
    FileText,
    Folder,
    Globe,
    Boxes,
    KeyRound,
    LayoutGrid,
    Mail,
    Plug,
    ScanSearch,
    ScrollText,
    ShieldAlert,
    Users,
    Webhook,
} from 'lucide-react';
import { NavFooter } from '@/components/nav-footer';
import { NavMain } from '@/components/nav-main';
import { NavUser } from '@/components/nav-user';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import type { NavItem } from '@/types';
import AppLogo from './app-logo';
import { dashboard } from '@/routes';
import { index as scheduledScansIndex } from '@/routes/scheduled-scans';
import { index as integrationsIndex } from '@/routes/integrations';
import { index as apiKeysIndex } from '@/routes/api-keys';
import { index as notificationEmailRoutesIndex } from '@/routes/notification-email-routes';
import { index as notificationWebhookRoutesIndex } from '@/routes/notification-webhook-routes';
import IssueController from '@/actions/App/Http/Controllers/IssueController';
import OrganizationController from '@/actions/App/Http/Controllers/OrganizationController';
import PropertyController from '@/actions/App/Http/Controllers/PropertyController';
import ScanController from '@/actions/App/Http/Controllers/ScanController';
import TeamController from '@/actions/App/Http/Controllers/TeamController';
import ConformanceReportController from '@/actions/App/Http/Controllers/ConformanceReportController';

const overviewNavItems: NavItem[] = [
    {
        title: 'Dashboard',
        href: dashboard(),
        icon: LayoutGrid,
    },
];

const accountNavItems: NavItem[] = [
    {
        title: 'Organizations',
        href: OrganizationController.index(),
        icon: Building2,
    },
    {
        title: 'Properties',
        href: PropertyController.index(),
        icon: Globe,
    },
    {
        title: 'Team',
        href: TeamController.index(),
        icon: Users,
    },
];

const scanningNavItems: NavItem[] = [
    {
        title: 'Scans',
        href: ScanController.index(),
        icon: ScanSearch,
    },
    {
        title: 'Issues',
        href: IssueController.index(),
        icon: CircleAlert,
    },
    {
        title: 'Issue Clusters',
        href: '/issue-clusters',
        icon: Boxes,
    },
];

const auditNavItems: NavItem[] = [
    {
        title: 'Audit Dashboard',
        href: '/audits/dashboard',
        icon: BarChart2,
    },
    {
        title: 'Audit Reports',
        href: '/audits',
        icon: File,
    },
    {
        title: 'Content Audit',
        href: '/content-audit',
        icon: FileText,
    },
];

const riskNavItems: NavItem[] = [
    {
        title: 'Risk Advisory',
        href: '/risk-advisory',
        icon: ShieldAlert,
    },
    {
        title: 'ACR / VPAT Reports',
        href: ConformanceReportController.index(),
        icon: FileText,
    },
    {
        title: 'Governance',
        href: '/governance',
        icon: ScrollText,
    },
];

const appSettingsNavItems: NavItem[] = [
    {
        title: 'Scheduled Scans',
        href: scheduledScansIndex(),
        icon: CalendarClock,
    },
    {
        title: 'Integrations',
        href: integrationsIndex(),
        icon: Plug,
    },
    {
        title: 'API Keys',
        href: apiKeysIndex(),
        icon: KeyRound,
    },
    {
        title: 'Notification Emails',
        href: notificationEmailRoutesIndex(),
        icon: Mail,
    },
    {
        title: 'Webhooks',
        href: notificationWebhookRoutesIndex(),
        icon: Webhook,
    },
];

const primaryNavItems: NavItem[] = [
    ...overviewNavItems,
    ...accountNavItems,
    ...scanningNavItems,
    ...auditNavItems,
    ...riskNavItems,
    ...appSettingsNavItems,
];

const footerNavItems: NavItem[] = [
    {
        title: 'Repository',
        href: 'https://github.com/laravel/react-starter-kit',
        icon: Folder,
    },
    {
        title: 'Documentation',
        href: 'https://laravel.com/docs/starter-kits#react',
        icon: BookOpen,
    },
];

export function AppSidebar() {
    return (
        <Sidebar collapsible="icon" variant="inset">
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" asChild>
                            <Link
                                href={dashboard()}
                                prefetch
                                aria-label="Dashboard"
                            >
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent>
                <nav aria-label="Primary">
                    <NavMain
                        items={overviewNavItems}
                        label="Overview"
                        matchItems={primaryNavItems}
                    />
                    <NavMain
                        items={accountNavItems}
                        label="Account & Access"
                        matchItems={primaryNavItems}
                    />
                    <NavMain
                        items={scanningNavItems}
                        label="Scanning & Issues"
                        matchItems={primaryNavItems}
                    />
                    <NavMain
                        items={auditNavItems}
                        label="Auditing"
                        matchItems={primaryNavItems}
                    />
                    <NavMain
                        items={riskNavItems}
                        label="Risk & Compliance"
                        matchItems={primaryNavItems}
                    />
                    <NavMain
                        items={appSettingsNavItems}
                        label="Settings"
                        matchItems={primaryNavItems}
                    />
                </nav>
            </SidebarContent>

            <SidebarFooter>
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
