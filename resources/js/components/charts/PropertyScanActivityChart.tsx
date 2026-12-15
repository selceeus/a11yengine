import { useEffect, useState } from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import {
    ScanActivityChartContent,
    type ActivityData,
} from './ScanActivityChartContent';

export function PropertyScanActivityChart({
    propertyId,
}: {
    propertyId: number;
}) {
    const [data, setData] = useState<ActivityData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError(null);

        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const query = new URLSearchParams({ timezone });

        fetch(`/api/properties/${propertyId}/scans/activity?${query}`, {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
        })
            .then((res) => {
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return res.json() as Promise<ActivityData>;
            })
            .then((json) => {
                setData(json);
                setLoading(false);
            })
            .catch((err: unknown) => {
                if (err instanceof Error && err.name !== 'AbortError') {
                    setError('Failed to load scan activity.');
                    setLoading(false);
                }
            });

        return () => controller.abort();
    }, [propertyId]);

    if (loading) return <Skeleton className="h-48 w-full rounded" />;
    if (error)
        return (
            <p role="alert" className="text-sm text-destructive">
                {error}
            </p>
        );

    return <ScanActivityChartContent data={data} property />;
}
