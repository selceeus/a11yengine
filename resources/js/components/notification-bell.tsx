import { usePage } from '@inertiajs/react';
import { Bell } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useEchoPrivate } from '@/hooks/use-echo';

type NotificationData = {
    scan_id?: number;
    property_name?: string;
    total_violations?: number;
    issue_id?: number;
    rule_key?: string;
    severity?: string;
    assigner_name?: string;
    title?: string;
    description?: string;
    [key: string]: unknown;
};

type Notification = {
    id: string;
    type: string;
    data: NotificationData;
    read_at: string | null;
    created_at: string;
};

type PaginatedResponse = {
    data: Notification[];
    current_page: number;
    last_page: number;
};

const pendingReadRequests = new Set<Promise<Response>>();

async function saveReadStatus(url: string, method: 'PATCH' | 'POST') {
    const token = document.cookie
        .split('; ')
        .find((cookie) => cookie.startsWith('XSRF-TOKEN='))
        ?.slice('XSRF-TOKEN='.length);
    const request = fetch(url, {
        method,
        headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-XSRF-TOKEN': token ? decodeURIComponent(token) : '',
        },
    });
    pendingReadRequests.add(request);
    try {
        const response = await request;
        if (!response.ok) {
            throw new Error(`Notification update failed: ${response.status}`);
        }
    } finally {
        pendingReadRequests.delete(request);
    }
}

function notificationTitle(n: Notification): string {
    if (n.type.includes('ActivityCompleted')) {
        return n.data.title ?? 'Activity completed';
    }
    if (n.type.includes('ScanCompleted')) {
        return `Scan completed: ${n.data.property_name ?? 'Unknown'}`;
    }
    if (n.type.includes('ScanFailed')) {
        return `Scan failed: ${n.data.property_name ?? 'Unknown'}`;
    }
    if (n.type.includes('IssueAssigned')) {
        return `Issue assigned: ${n.data.rule_key ?? 'Unknown'}`;
    }
    if (n.type.includes('IssueMentioned')) {
        return `Mentioned in issue: ${n.data.rule_key ?? 'Unknown'}`;
    }
    return 'Notification';
}

function notificationDescription(n: Notification): string {
    if (n.type.includes('ActivityCompleted')) {
        return n.data.description ?? '';
    }
    if (n.type.includes('ScanCompleted')) {
        return `${n.data.total_violations ?? 0} violations found`;
    }
    if (n.type.includes('ScanFailed')) {
        return (
            (n.data.error_message as string) ??
            'An error occurred during the scan.'
        );
    }
    if (n.type.includes('IssueAssigned')) {
        return `${n.data.severity ?? ''} severity — assigned by ${n.data.assigner_name ?? 'someone'}`;
    }
    if (n.type.includes('IssueMentioned')) {
        return `${n.data.severity ?? ''} severity — mentioned by ${(n.data.mentioned_by_name as string) ?? 'someone'}`;
    }
    return '';
}

function timeAgo(dateString: string): string {
    const seconds = Math.floor(
        (Date.now() - new Date(dateString).getTime()) / 1000,
    );
    if (seconds < 60) return 'just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
}

export function NotificationBell() {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [open, setOpen] = useState(false);
    const [error, setError] = useState('');
    const [announcement, setAnnouncement] = useState<{
        key: string;
        text: string;
    } | null>(null);
    const seenIds = useRef<Set<string> | null>(null);
    const fetchVersion = useRef(0);
    const agencyId = usePage().props.auth?.agencyId;

    const fetchNotifications = useCallback(async () => {
        const version = ++fetchVersion.current;
        try {
            await Promise.allSettled([...pendingReadRequests]);
            const res = await fetch('/api/notifications', {
                cache: 'no-store',
                headers: {
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
            });
            if (!res.ok) {
                throw new Error(`Notification request failed: ${res.status}`);
            }
            const data: PaginatedResponse = await res.json();
            if (version !== fetchVersion.current) {
                return;
            }
            if (seenIds.current !== null) {
                const newCompletions = data.data.filter(
                    (n) =>
                        !seenIds.current?.has(n.id) &&
                        !n.read_at &&
                        (n.type.includes('ActivityCompleted') ||
                            n.type.includes('ScanCompleted')),
                );
                if (newCompletions.length > 0) {
                    const first = newCompletions[0];
                    const description = notificationDescription(first);
                    setAnnouncement({
                        key: newCompletions.map((n) => n.id).join(','),
                        text:
                            newCompletions.length === 1
                                ? `${notificationTitle(first)}${description ? `. ${description}` : ''}`
                                : `${newCompletions.length} activities completed`,
                    });
                }
            }
            seenIds.current = new Set([
                ...(seenIds.current ?? []),
                ...data.data.map((n) => n.id),
            ]);
            setNotifications(data.data.slice(0, 10));
            setUnreadCount(data.data.filter((n) => !n.read_at).length);
        } catch (error) {
            console.error('Unable to load notifications.', error);
            if (version === fetchVersion.current) {
                setError('Unable to load notifications. Please try again.');
            }
        }
    }, []);

    useEffect(() => {
        fetchNotifications();
        const interval = setInterval(fetchNotifications, 30000);
        return () => clearInterval(interval);
    }, [fetchNotifications]);

    // Real-time: refresh notifications when a scan completes, fails, or progress updates
    useEchoPrivate(agencyId ? `agency.${agencyId}` : null, {
        ScanCompleted: () => fetchNotifications(),
        ScanFailed: () => fetchNotifications(),
        ScanProgressUpdated: () => fetchNotifications(),
    });

    const markAsRead = async (id: string) => {
        ++fetchVersion.current;
        setError('');
        try {
            await saveReadStatus(`/api/notifications/${id}/read`, 'PATCH');
            await fetchNotifications();
        } catch (error) {
            console.error('Unable to mark notification as read.', error);
            setError('Unable to mark notification as read. Please try again.');
        }
    };

    const markAllAsRead = async () => {
        ++fetchVersion.current;
        setError('');
        try {
            await saveReadStatus('/api/notifications/read-all', 'POST');
            await fetchNotifications();
        } catch (error) {
            console.error('Unable to mark notifications as read.', error);
            setError('Unable to mark notifications as read. Please try again.');
        }
    };

    return (
        <>
            <span role="alert" className="text-sm text-destructive">
                {error}
            </span>
            <span className="sr-only" role="status">
                {announcement && (
                    <span key={announcement.key}>{announcement.text}</span>
                )}
            </span>
            <DropdownMenu open={open} onOpenChange={setOpen}>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="relative">
                        <Bell className="h-5 w-5" />
                        {unreadCount > 0 && (
                            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">
                                {unreadCount > 9 ? '9+' : unreadCount}
                            </span>
                        )}
                        <span className="sr-only">
                            {unreadCount > 0
                                ? `Notifications, ${unreadCount} unread`
                                : 'Notifications'}
                        </span>
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-80">
                    <div className="flex items-center justify-between px-2">
                        <DropdownMenuLabel>Notifications</DropdownMenuLabel>
                        {unreadCount > 0 && (
                            <DropdownMenuItem
                                onSelect={() => {
                                    markAllAsRead();
                                }}
                                className="text-xs text-muted-foreground hover:text-foreground"
                            >
                                Mark all read
                            </DropdownMenuItem>
                        )}
                    </div>
                    <DropdownMenuSeparator />
                    {notifications.length === 0 ? (
                        <div className="px-2 py-4 text-center text-sm text-muted-foreground">
                            No notifications
                        </div>
                    ) : (
                        notifications.map((n) => (
                            <DropdownMenuItem
                                key={n.id}
                                className="flex cursor-pointer items-start gap-2 py-2"
                                onClick={() => {
                                    if (!n.read_at) markAsRead(n.id);
                                }}
                            >
                                <div className="flex-1 space-y-0.5">
                                    <p
                                        className={`text-sm leading-tight ${!n.read_at ? 'font-semibold' : ''}`}
                                    >
                                        {notificationTitle(n)}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {notificationDescription(n)}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {timeAgo(n.created_at)}
                                    </p>
                                </div>
                                {!n.read_at && (
                                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" />
                                )}
                            </DropdownMenuItem>
                        ))
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
        </>
    );
}
