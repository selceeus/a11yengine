import { Link } from '@inertiajs/react';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
    SidebarGroup,
    SidebarGroupLabel,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    useSidebar,
} from '@/components/ui/sidebar';
import { useCurrentUrl } from '@/hooks/use-current-url';
import type { NavItem } from '@/types';

export function NavMain({
    items = [],
    label = 'Platform',
    matchItems = items,
}: {
    items: NavItem[];
    label?: string;
    matchItems?: NavItem[];
}) {
    const { getNavMatch } = useCurrentUrl();
    const candidateHrefs = matchItems.map((item) => item.href);
    const { state, isMobile } = useSidebar();
    const storageKey = `sidebar-group:${label}`;
    const [isOpen, setIsOpen] = useState(() => {
        if (typeof window === 'undefined') {
            return true;
        }

        try {
            return window.sessionStorage.getItem(storageKey) !== 'false';
        } catch (error) {
            console.error('Unable to restore sidebar group state.', error);
            return true;
        }
    });
    const isIconOnly = state === 'collapsed' && !isMobile;

    function handleOpenChange(open: boolean): void {
        setIsOpen(open);

        try {
            window.sessionStorage.setItem(storageKey, String(open));
        } catch (error) {
            console.error('Unable to save sidebar group state.', error);
        }
    }

    return (
        <Collapsible
            open={isIconOnly || isOpen}
            onOpenChange={handleOpenChange}
            asChild
        >
            <SidebarGroup className="px-2 py-0">
                {!isIconOnly && (
                    <CollapsibleTrigger asChild>
                        <SidebarGroupLabel asChild>
                            <button
                                type="button"
                                className="min-h-8 w-full gap-2 text-left"
                            >
                                {label}
                                <ChevronRight
                                    aria-hidden="true"
                                    className={`ml-auto ${isOpen ? 'rotate-90' : ''}`}
                                />
                            </button>
                        </SidebarGroupLabel>
                    </CollapsibleTrigger>
                )}
                <CollapsibleContent>
                    <SidebarMenu>
                        {items.map((item) => {
                            const match = getNavMatch(
                                item.href,
                                candidateHrefs,
                            );

                            return (
                                <SidebarMenuItem key={item.title}>
                                    <SidebarMenuButton
                                        asChild
                                        isActive={match !== null}
                                        tooltip={{ children: item.title }}
                                        aria-current={
                                            match === 'exact'
                                                ? 'page'
                                                : match === 'section'
                                                  ? 'true'
                                                  : undefined
                                        }
                                    >
                                        <Link href={item.href} prefetch>
                                            {item.icon && (
                                                <item.icon aria-hidden="true" />
                                            )}
                                            <span>{item.title}</span>
                                        </Link>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            );
                        })}
                    </SidebarMenu>
                </CollapsibleContent>
            </SidebarGroup>
        </Collapsible>
    );
}
