import { Badge } from '@/components/ui/badge';
import type { ScanStatus } from '@/lib/scan-presentation';

const variants: Record<
    ScanStatus,
    'default' | 'secondary' | 'destructive' | 'outline'
> = {
    pending: 'outline',
    running: 'secondary',
    completed: 'default',
    failed: 'destructive',
};

export function ScanStatusBadge({
    status,
    className,
    showRunningIndicator = false,
}: {
    status: ScanStatus;
    className?: string;
    showRunningIndicator?: boolean;
}) {
    return (
        <Badge variant={variants[status]} className={className}>
            {showRunningIndicator && status === 'running' && (
                <span className="mr-1.5 inline-block size-2 animate-pulse rounded-full bg-current" />
            )}
            {status}
        </Badge>
    );
}
