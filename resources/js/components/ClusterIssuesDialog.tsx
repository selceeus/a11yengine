import { useEffect, useRef, useState } from 'react';
import IssueController from '@/actions/App/Http/Controllers/IssueController';
import IssueAssigner, { type AssignableUser } from '@/components/IssueAssigner';
import { Badge } from '@/components/ui/badge';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';

type ClusterSelection = {
    name: string;
    index: number;
    reportId: number;
    issueCount: number;
};

type Issue = {
    id: number;
    rule_key: string;
    severity: string;
    status: string;
    wcag_category: string | null;
    wcag_criteria: string | null;
    occurrence_count: number;
    last_detected_at: string | null;
    due_date: string | null;
    property: { id: number; name: string } | null;
    assigned_user_id: number | null;
    assigned_user: AssignableUser | null;
};

type IssueData = {
    issues: Issue[];
    users: AssignableUser[];
    can_assign: boolean;
};

export function ClusterIssuesDialog({
    propertyId,
    selection,
    onClose,
    restoreFocus,
}: {
    propertyId: number;
    selection: ClusterSelection | null;
    onClose: () => void;
    restoreFocus: (event: Event) => void;
}) {
    const [result, setResult] = useState<{
        selection: ClusterSelection;
        data: IssueData | null;
        error: string | null;
    } | null>(null);
    const titleRef = useRef<HTMLHeadingElement>(null);
    const data = result?.selection === selection ? result?.data : null;
    const error = result?.selection === selection ? result?.error : null;

    useEffect(() => {
        if (!selection) return;

        const controller = new AbortController();
        let active = true;
        fetch(
            `/api/properties/${propertyId}/issue-clusters/${selection.reportId}/clusters/${selection.index}/issues`,
            {
                headers: { Accept: 'application/json' },
                signal: controller.signal,
            },
        )
            .then((response) => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                return response.json() as Promise<IssueData>;
            })
            .then((result) => {
                if (active) setResult({ selection, data: result, error: null });
            })
            .catch((err: unknown) => {
                if (
                    active &&
                    !(err instanceof DOMException && err.name === 'AbortError')
                ) {
                    setResult({
                        selection,
                        data: null,
                        error: 'Could not load the cluster issues. Close the dialog and try again.',
                    });
                }
            });

        return () => {
            active = false;
            controller.abort();
        };
    }, [propertyId, selection]);

    return (
        <Dialog
            open={selection !== null}
            onOpenChange={(open) => {
                if (!open) onClose();
            }}
        >
            <DialogContent
                className="max-h-[90dvh] overflow-y-auto sm:max-w-7xl"
                onOpenAutoFocus={(event) => {
                    event.preventDefault();
                    titleRef.current?.focus();
                }}
                onCloseAutoFocus={restoreFocus}
            >
                <DialogHeader>
                    <DialogTitle ref={titleRef} tabIndex={-1}>
                        Issues in {selection?.name}
                    </DialogTitle>
                    <DialogDescription>
                        Review the issues in this cluster and their assignments.
                    </DialogDescription>
                </DialogHeader>
                {error && (
                    <p role="alert" className="text-destructive">
                        {error}
                    </p>
                )}
                {!data && !error && <p role="status">Loading issues...</p>}
                <p role="status" className="sr-only">
                    {data &&
                        `${data.issues.length} ${data.issues.length === 1 ? 'issue' : 'issues'} loaded.${
                            data.issues.length < (selection?.issueCount ?? 0)
                                ? ' Some issues in this cluster are no longer available.'
                                : ''
                        }`}
                </p>
                {data && (
                    <>
                        {data.issues.length < (selection?.issueCount ?? 0) && (
                            <p>
                                Some issues in this cluster are no longer
                                available.
                            </p>
                        )}
                        {data.issues.length === 0 ? (
                            <p>
                                No issues in this cluster are currently
                                available.
                            </p>
                        ) : (
                            <div
                                role="region"
                                aria-label="Cluster issues table"
                                tabIndex={0}
                                className="max-w-full min-w-0 overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                            >
                                <table className="w-full text-sm">
                                    <caption className="sr-only">
                                        Issues in {selection?.name}
                                    </caption>
                                    <thead>
                                        <tr>
                                            {[
                                                'Severity',
                                                'Rule',
                                                'Status',
                                                'WCAG',
                                                'Occurrences',
                                                'Last detected',
                                                'Due',
                                                'Property',
                                                'Assigned to',
                                                'Actions',
                                            ].map((column) => (
                                                <th
                                                    key={column}
                                                    scope="col"
                                                    className="px-3 py-2 text-left"
                                                >
                                                    {column}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.issues.map((issue) => (
                                            <tr
                                                key={issue.id}
                                                className="border-t"
                                            >
                                                <td className="px-3 py-2">
                                                    <Badge variant="outline">
                                                        {issue.severity}
                                                    </Badge>
                                                </td>
                                                <th
                                                    scope="row"
                                                    className="px-3 py-2 text-left"
                                                >
                                                    {issue.rule_key}
                                                </th>
                                                <td className="px-3 py-2">
                                                    {issue.status.replaceAll(
                                                        '_',
                                                        ' ',
                                                    )}
                                                </td>
                                                <td className="px-3 py-2">
                                                    {issue.wcag_criteria ??
                                                        issue.wcag_category?.replaceAll(
                                                            '-',
                                                            ' ',
                                                        ) ??
                                                        '—'}
                                                </td>
                                                <td className="px-3 py-2">
                                                    {issue.occurrence_count}
                                                </td>
                                                <td className="px-3 py-2">
                                                    {issue.last_detected_at
                                                        ? new Date(
                                                              issue.last_detected_at,
                                                          ).toLocaleDateString()
                                                        : '—'}
                                                </td>
                                                <td className="px-3 py-2">
                                                    {issue.due_date
                                                        ? new Date(
                                                              issue.due_date,
                                                          ).toLocaleDateString()
                                                        : '—'}
                                                </td>
                                                <td className="px-3 py-2">
                                                    {issue.property?.name ??
                                                        '—'}
                                                </td>
                                                <td className="px-3 py-2">
                                                    {data.can_assign ? (
                                                        <IssueAssigner
                                                            issue={issue}
                                                            users={data.users}
                                                            canAssign
                                                            label={`Assignee for ${issue.rule_key} (issue ${issue.id})`}
                                                            onAssigned={(
                                                                assignedUser,
                                                                status,
                                                            ) =>
                                                                setResult(
                                                                    (
                                                                        current,
                                                                    ) =>
                                                                        current?.data &&
                                                                        current.selection ===
                                                                            selection
                                                                            ? {
                                                                                  ...current,
                                                                                  data: {
                                                                                      ...current.data,
                                                                                      issues: current.data.issues.map(
                                                                                          (
                                                                                              item,
                                                                                          ) =>
                                                                                              item.id ===
                                                                                              issue.id
                                                                                                  ? {
                                                                                                        ...item,
                                                                                                        assigned_user:
                                                                                                            assignedUser,
                                                                                                        assigned_user_id:
                                                                                                            assignedUser?.id ??
                                                                                                            null,
                                                                                                        status,
                                                                                                    }
                                                                                                  : item,
                                                                                      ),
                                                                                  },
                                                                              }
                                                                            : current,
                                                                )
                                                            }
                                                        />
                                                    ) : (
                                                        (issue.assigned_user
                                                            ?.name ?? '—')
                                                    )}
                                                </td>
                                                <td className="px-3 py-2">
                                                    <a
                                                        href={
                                                            IssueController.show(
                                                                issue.id,
                                                            ).url
                                                        }
                                                        className="text-primary underline"
                                                        aria-label={`View ${issue.rule_key} (issue ${issue.id})`}
                                                    >
                                                        View
                                                    </a>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
