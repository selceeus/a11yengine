import { usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { AgencyInsightsChat } from '@/components/agency-insights-chat';
import { SidebarProvider } from '@/components/ui/sidebar';

type Props = {
    children: ReactNode;
    variant?: 'header' | 'sidebar';
};

export function AppShell({ children, variant = 'header' }: Props) {
    const isOpen = usePage().props.sidebarOpen;
    const auth = usePage().props.auth;
    const chat = auth?.canUseInsights ? (
        <AgencyInsightsChat key={`${auth.user.id}-${auth.agencyId}`} />
    ) : null;

    if (variant === 'header') {
        return (
            <div
                className={`flex min-h-screen w-full flex-col${chat ? 'pb-20' : ''}`}
            >
                {children}
                {chat}
            </div>
        );
    }

    return (
        <SidebarProvider
            defaultOpen={isOpen}
            className={chat ? 'pb-20' : undefined}
        >
            {children}
            {chat}
        </SidebarProvider>
    );
}
