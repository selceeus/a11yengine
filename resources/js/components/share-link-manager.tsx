import { router, useForm } from '@inertiajs/react';
import { Share2 } from 'lucide-react';
import {
    useEffect,
    useId,
    useRef,
    useState,
    type ChangeEvent,
    type FormEvent,
    type Ref,
} from 'react';
import ShareLinkController from '@/actions/App/Http/Controllers/ShareLinkController';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useClipboard } from '@/hooks/use-clipboard';

export type ShareLinkSummary = {
    id: number;
    created_at: string;
    expires_at: string | null;
    revoked_at: string | null;
    is_active: boolean;
    has_password: boolean;
    view_count: number;
    max_views: number | null;
};

type ReportType = 'audit' | 'governance' | 'conformance' | 'statement';

type PasswordFieldProps = {
    id: string;
    label: string;
    value: string;
    autocomplete: 'current-password' | 'new-password';
    description: string;
    error?: string;
    required?: boolean;
    inputRef?: Ref<HTMLInputElement>;
    onChange: (value: string) => void;
};

export function AccessiblePasswordField({
    id,
    label,
    value,
    autocomplete,
    description,
    error,
    required = false,
    inputRef,
    onChange,
}: PasswordFieldProps) {
    const helpId = `${id}-help`;
    const errorId = `${id}-error`;
    const [visible, setVisible] = useState(false);

    return (
        <div className="flex flex-col gap-1.5">
            <Label htmlFor={id}>{label}</Label>
            <div className="flex items-center gap-2">
                <Input
                    id={id}
                    ref={inputRef}
                    className="border-neutral-600 aria-invalid:border-neutral-600 dark:border-neutral-400 dark:aria-invalid:border-neutral-400"
                    type={visible ? 'text' : 'password'}
                    autoComplete={autocomplete}
                    value={value}
                    required={required}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `${helpId} ${errorId}` : helpId}
                    onChange={(event: ChangeEvent<HTMLInputElement>) =>
                        onChange(event.target.value)
                    }
                />
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="border-neutral-600 dark:border-neutral-400"
                    aria-label={visible ? 'Hide password' : 'Show password'}
                    onClick={() => setVisible((previous) => !previous)}
                >
                    {visible ? 'Hide' : 'Show'}
                </Button>
            </div>
            <p id={helpId} className="text-sm text-muted-foreground">
                {description}
            </p>
            {error && (
                <p id={errorId} className="text-sm text-destructive-foreground">
                    {error}
                </p>
            )}
        </div>
    );
}

function formatDate(value: string | null): string {
    return value
        ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(
              new Date(value),
          )
        : 'No expiry';
}

export function ShareLinkManager({
    reportType,
    reportId,
    canCreate,
    links,
    shareUrl,
    defaultExpiryDate,
}: {
    reportType: ReportType;
    reportId: number;
    canCreate: boolean;
    links: ShareLinkSummary[];
    shareUrl: string | null;
    defaultExpiryDate: string;
}) {
    const id = useId();
    const [open, setOpen] = useState(false);
    const openRef = useRef(false);
    const titleRef = useRef<HTMLHeadingElement>(null);
    const form = useForm({
        report_type: reportType,
        report_id: reportId,
        expires_at: defaultExpiryDate,
        password: '',
        max_views: '',
    });
    const [dismissedShareUrl, setDismissedShareUrl] = useState<string | null>(
        null,
    );
    const [status, setStatus] = useState('');
    const [copied, copy] = useClipboard();
    const shareUrlInputRef = useRef<HTMLInputElement>(null);
    const createButtonRef = useRef<HTMLButtonElement>(null);
    const existingLinksHeadingRef = useRef<HTMLHeadingElement>(null);
    const visibleShareUrl =
        shareUrl && dismissedShareUrl !== shareUrl ? shareUrl : null;

    useEffect(() => {
        if (visibleShareUrl && openRef.current) {
            shareUrlInputRef.current?.focus();
        }
    }, [visibleShareUrl]);

    useEffect(() => {
        if (!openRef.current || !Object.keys(form.errors).length) {
            return;
        }

        const firstError = ['expires_at', 'max_views', 'password'].find(
            (field) => field in form.errors,
        );
        document.getElementById(`${id}-${firstError}`)?.focus();
    }, [form.errors, id]);

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setStatus('');
        form.post(ShareLinkController.store.url(), {
            preserveScroll: true,
            onSuccess: () => {
                form.setData({
                    report_type: reportType,
                    report_id: reportId,
                    expires_at: defaultExpiryDate,
                    password: '',
                    max_views: '',
                });
            },
        });
    }

    async function copyShareUrl() {
        if (!visibleShareUrl) {
            return;
        }

        const succeeded = await copy(visibleShareUrl);
        setStatus(
            succeeded
                ? 'Share link copied.'
                : 'The share link could not be copied. Select and copy the URL.',
        );
    }

    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                openRef.current = nextOpen;
                setOpen(nextOpen);
            }}
        >
            <DialogTrigger asChild>
                <Button type="button" variant="outline" className="self-start">
                    <Share2 aria-hidden="true" />
                    Share {reportType === 'statement' ? 'statement' : 'report'}
                </Button>
            </DialogTrigger>
            <DialogContent
                className="flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden sm:max-w-2xl [&>button]:grid [&>button]:size-8 [&>button]:place-items-center"
                onOpenAutoFocus={(event) => {
                    event.preventDefault();
                    titleRef.current?.focus();
                }}
            >
                <DialogHeader className="shrink-0 pr-6">
                    <DialogTitle ref={titleRef} tabIndex={-1}>
                        Share this{' '}
                        {reportType === 'statement' ? 'statement' : 'report'}
                    </DialogTitle>
                    <DialogDescription>
                        Anyone with the URL can view this read-only{' '}
                        {reportType === 'statement' ? 'statement' : 'report'}.
                        Revoke a link at any time.
                    </DialogDescription>
                </DialogHeader>
                <div className="min-h-0 overflow-y-auto overscroll-contain p-1">
                    {visibleShareUrl && (
                        <div className="mt-4 rounded-md border border-primary/30 bg-primary/5 p-4">
                            <p className="font-medium">
                                New share link — copy it now; it will not be
                                shown again.
                            </p>
                            <Label
                                htmlFor={`${id}-share-url`}
                                className="mt-3 block"
                            >
                                Share URL
                            </Label>
                            <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                                <Input
                                    id={`${id}-share-url`}
                                    ref={shareUrlInputRef}
                                    className="border-neutral-600 dark:border-neutral-400"
                                    value={visibleShareUrl}
                                    readOnly
                                    onFocus={(event) =>
                                        event.currentTarget.select()
                                    }
                                />
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="border-neutral-600 dark:border-neutral-400"
                                    onClick={copyShareUrl}
                                >
                                    Copy link
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={() => {
                                        setDismissedShareUrl(shareUrl);
                                        setStatus(
                                            'Share link hidden. It will not be shown again.',
                                        );
                                        (
                                            createButtonRef.current ??
                                            titleRef.current
                                        )?.focus();
                                    }}
                                >
                                    Dismiss
                                </Button>
                            </div>
                        </div>
                    )}

                    {canCreate ? (
                        <form
                            onSubmit={submit}
                            className="mt-5 grid gap-4 sm:grid-cols-2"
                        >
                            <div className="flex flex-col gap-1.5">
                                <Label htmlFor={`${id}-expires_at`}>
                                    Expiry date (optional)
                                </Label>
                                <Input
                                    id={`${id}-expires_at`}
                                    className="border-neutral-600 aria-invalid:border-neutral-600 dark:border-neutral-400 dark:aria-invalid:border-neutral-400"
                                    type="date"
                                    value={form.data.expires_at}
                                    aria-invalid={Boolean(
                                        form.errors.expires_at,
                                    )}
                                    aria-describedby={
                                        form.errors.expires_at
                                            ? `${id}-expiry-help ${id}-expires_at-error`
                                            : `${id}-expiry-help`
                                    }
                                    onChange={(event) =>
                                        form.setData(
                                            'expires_at',
                                            event.target.value,
                                        )
                                    }
                                />
                                <p
                                    id={`${id}-expiry-help`}
                                    className="text-sm text-muted-foreground"
                                >
                                    Defaults to 30 days from today. Clear the
                                    date for a link with no expiry.
                                </p>
                                {form.errors.expires_at && (
                                    <p
                                        id={`${id}-expires_at-error`}
                                        className="text-sm text-destructive-foreground"
                                    >
                                        {form.errors.expires_at}
                                    </p>
                                )}
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <Label htmlFor={`${id}-max_views`}>
                                    Maximum views (optional)
                                </Label>
                                <Input
                                    id={`${id}-max_views`}
                                    className="border-neutral-600 aria-invalid:border-neutral-600 dark:border-neutral-400 dark:aria-invalid:border-neutral-400"
                                    type="number"
                                    min={1}
                                    max={1000000}
                                    step={1}
                                    value={form.data.max_views}
                                    aria-invalid={Boolean(
                                        form.errors.max_views,
                                    )}
                                    aria-describedby={
                                        form.errors.max_views
                                            ? `${id}-views-help ${id}-max_views-error`
                                            : `${id}-views-help`
                                    }
                                    onChange={(event) =>
                                        form.setData(
                                            'max_views',
                                            event.target.value,
                                        )
                                    }
                                />
                                <p
                                    id={`${id}-views-help`}
                                    className="text-sm text-muted-foreground"
                                >
                                    Leave blank for unlimited views.
                                </p>
                                {form.errors.max_views && (
                                    <p
                                        id={`${id}-max_views-error`}
                                        className="text-sm text-destructive-foreground"
                                    >
                                        {form.errors.max_views}
                                    </p>
                                )}
                            </div>

                            <div className="sm:col-span-2">
                                <AccessiblePasswordField
                                    id={`${id}-password`}
                                    label="Password (optional)"
                                    value={form.data.password}
                                    autocomplete="new-password"
                                    description="Use at least 12 characters and send the password to recipients separately."
                                    error={form.errors.password}
                                    onChange={(value) =>
                                        form.setData('password', value)
                                    }
                                />
                            </div>

                            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                                <Button
                                    ref={createButtonRef}
                                    type="submit"
                                    disabled={form.processing}
                                >
                                    {form.processing
                                        ? 'Creating link…'
                                        : 'Create share link'}
                                </Button>
                            </div>
                        </form>
                    ) : (
                        <p className="mt-4 rounded-md bg-muted p-3 text-sm">
                            Only published ACRs and completed audit or
                            governance reports can be shared.
                        </p>
                    )}

                    <p
                        role="status"
                        aria-live="polite"
                        aria-atomic="true"
                        className="mt-3 text-sm text-muted-foreground"
                    >
                        {form.processing
                            ? 'Creating share link…'
                            : status ||
                              (visibleShareUrl
                                  ? 'Share link created. Copy it now; it will not be shown again.'
                                  : '') ||
                              (copied ? 'Share link copied.' : '')}
                    </p>

                    <div className="mt-6">
                        <h3
                            ref={existingLinksHeadingRef}
                            tabIndex={-1}
                            className="font-medium"
                        >
                            Existing links
                        </h3>
                        {links.length === 0 ? (
                            <p className="mt-2 text-sm text-muted-foreground">
                                No share links have been created.
                            </p>
                        ) : (
                            <ul className="mt-3 divide-y rounded-md border">
                                {links.map((link) => {
                                    const isRevoked = link.revoked_at !== null;

                                    return (
                                        <li
                                            key={link.id}
                                            className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between"
                                        >
                                            <div className="text-sm">
                                                <p className="font-medium">
                                                    {isRevoked
                                                        ? 'Revoked'
                                                        : link.is_active
                                                          ? 'Active'
                                                          : 'Expired or view limit reached'}{' '}
                                                    · created{' '}
                                                    {formatDate(
                                                        link.created_at,
                                                    )}
                                                </p>
                                                <p className="text-muted-foreground">
                                                    Expires:{' '}
                                                    {formatDate(
                                                        link.expires_at,
                                                    )}{' '}
                                                    · {link.view_count}
                                                    {link.max_views === null
                                                        ? ' views'
                                                        : ` of ${link.max_views} views`}
                                                    {link.has_password
                                                        ? ' · password protected'
                                                        : ''}
                                                </p>
                                            </div>
                                            {!isRevoked && (
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    className="border-neutral-600 dark:border-neutral-400"
                                                    aria-label={`Revoke link created ${formatDate(link.created_at)}`}
                                                    onClick={() => {
                                                        if (
                                                            window.confirm(
                                                                'Revoke this share link? Anyone using it will lose access.',
                                                            )
                                                        ) {
                                                            router.delete(
                                                                ShareLinkController.destroy.url(
                                                                    {
                                                                        sharedLink:
                                                                            link.id,
                                                                    },
                                                                ),
                                                                {
                                                                    preserveScroll: true,
                                                                    onSuccess:
                                                                        () => {
                                                                            setStatus(
                                                                                'Share link revoked.',
                                                                            );
                                                                            if (
                                                                                openRef.current
                                                                            ) {
                                                                                existingLinksHeadingRef.current?.focus();
                                                                            }
                                                                        },
                                                                },
                                                            );
                                                        }
                                                    }}
                                                >
                                                    Revoke link
                                                </Button>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
