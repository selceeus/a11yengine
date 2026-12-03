export function StatCard({
    label,
    value,
    capitalize,
}: {
    label: string;
    value: string;
    capitalize?: boolean;
}) {
    return (
        <div className="rounded border bg-card p-4">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd
                className={
                    capitalize
                        ? 'mt-1 font-medium capitalize'
                        : 'mt-1 font-medium'
                }
            >
                {value}
            </dd>
        </div>
    );
}
