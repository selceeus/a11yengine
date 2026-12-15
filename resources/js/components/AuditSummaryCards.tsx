import { Link } from '@inertiajs/react';

export type AuditSummary = {
    id: number;
    title: string;
    generated_at: string | null;
    property: { id: number; name: string } | null;
};

export function AuditSummaryCards({ audits }: { audits: AuditSummary[] }) {
    if (audits.length === 0) {
        return (
            <p className="py-4 text-center text-sm text-muted-foreground">
                No completed audits yet.{' '}
                <Link href="/audits" className="text-primary underline">
                    Run an audit
                </Link>
            </p>
        );
    }

    return (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {audits.map((audit) => (
                <Link
                    key={audit.id}
                    href={`/audits/${audit.id}`}
                    className="block rounded border bg-card p-5 transition-colors hover:bg-muted/30"
                >
                    <div className="mb-3 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <p className="line-clamp-2 leading-tight font-medium">
                                {audit.title}
                            </p>
                            {audit.property && (
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                    {audit.property.name}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="text-xs text-muted-foreground">
                        {audit.generated_at && (
                            <span>
                                {new Date(
                                    audit.generated_at,
                                ).toLocaleDateString()}
                            </span>
                        )}
                    </div>
                </Link>
            ))}
        </div>
    );
}
