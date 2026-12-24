import { SlidersHorizontal } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
    Command,
    CommandEmpty,
    CommandInput,
    CommandItem,
    CommandList,
} from '@/components/ui/command';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { query } from '@/routes/command-center';
import {
    index as conversationIndex,
    show as showConversation,
    store as storeMessage,
} from '@/routes/command-center/conversations';
import {
    preview as previewScan,
    show as showScan,
    store as storeScan,
} from '@/routes/command-center/scans';

type Mode = 'ask' | 'find' | 'do';
type Kind = 'properties' | 'active_issues' | 'failed_scans';
type RecordItem = {
    id: number;
    name?: string;
    property?: string | null;
    base_url?: string;
    rule_key?: string;
    description?: string | null;
    status?: string;
    url: string;
};
type QueryResult = { results: RecordItem[]; has_more: boolean };
type Source = { id: string; label: string; url: string; data: QueryResult };
type Message = {
    id: number;
    role: 'user' | 'assistant';
    status: 'pending' | 'completed' | 'failed';
    content: string | null;
    sources: Source[] | null;
};
type Conversation = { id: number; title: string; messages?: Message[] };
type ScanPreview = {
    property_id: number;
    name: string;
    base_url: string;
    settings: {
        max_pages: number;
        max_depth: number;
        discover_sitemap: boolean;
        wcag_version: string;
        include_patterns: string[];
        exclude_patterns: string[];
        ordered_urls: string[];
    };
    fingerprint: string;
};
type ScanResult = { id: number; status: string; url: string };
type RecognitionEvent = {
    resultIndex: number;
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
};
type Recognition = {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onresult: ((event: RecognitionEvent) => void) | null;
    onerror: ((event: { error: string }) => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
};
type SpeechWindow = Window & {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
};

const control =
    'min-h-11 w-full rounded-md border border-slate-500 bg-white px-3 py-2 text-left text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current disabled:opacity-60 dark:border-slate-400 dark:bg-slate-900 dark:text-slate-50';
const button =
    'min-h-11 rounded-md border border-slate-500 bg-white px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current disabled:opacity-60 dark:border-slate-400 dark:bg-slate-900 dark:text-slate-50';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
    const response = await fetch(url, {
        ...options,
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-CSRF-TOKEN':
                document.querySelector<HTMLMetaElement>(
                    'meta[name="csrf-token"]',
                )?.content ?? '',
        },
    });
    if (!response.ok) {
        let message = 'The request could not be completed. Please try again.';
        try {
            const body: { message?: string } = await response.json();
            if (body.message) message = body.message;
        } catch {
            if (response.status === 401 || response.status === 419) {
                message =
                    'Your session expired. Refresh the page and sign in again.';
            }
        }
        throw new Error(message);
    }
    return response.json();
}

function itemLabel(item: RecordItem): string {
    return item.name ?? item.rule_key ?? `Scan #${item.id}`;
}

export function CommandCenter() {
    const id = useId();
    const opener = useRef<HTMLElement | null>(null);
    const voiceButton = useRef<HTMLButtonElement>(null);
    const questionInput = useRef<HTMLTextAreaElement>(null);
    const speech = useRef<Recognition | null>(null);
    const sending = useRef(false);
    const querySequence = useRef(0);
    const [open, setOpen] = useState(false);
    const [mode, setMode] = useState<Mode>('ask');
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [conversation, setConversation] = useState<Conversation | null>(null);
    const [question, setQuestion] = useState('');
    const [commandSearch, setCommandSearch] = useState('');
    const [propertySearch, setPropertySearch] = useState('');
    const [kind, setKind] = useState<Kind>('properties');
    const [results, setResults] = useState<QueryResult | null>(null);
    const [properties, setProperties] = useState<QueryResult | null>(null);
    const [propertyId, setPropertyId] = useState('');
    const [review, setReview] = useState<ScanPreview | null>(null);
    const [requestKey, setRequestKey] = useState('');
    const [scan, setScan] = useState<ScanResult | null>(null);
    const [busy, setBusy] = useState(false);
    const [listening, setListening] = useState(false);
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    const pending =
        conversation?.messages?.some(
            (message) => message.status === 'pending',
        ) ?? false;

    const fail = useCallback((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError')
            return;
        setError(
            cause instanceof Error
                ? cause.message
                : 'The request could not be completed.',
        );
    }, []);

    const cancelVoice = useCallback((resetListening = true) => {
        const recognizer = speech.current;
        if (!recognizer) return;
        speech.current = null;
        recognizer.onresult = null;
        recognizer.onerror = null;
        recognizer.onend = null;
        recognizer.stop();
        if (resetListening) {
            setListening(false);
            setNotice('Listening stopped.');
        }
    }, []);

    useEffect(() => {
        const handleKey = (event: KeyboardEvent) => {
            if (
                (event.ctrlKey || event.metaKey) &&
                event.shiftKey &&
                event.key.toLowerCase() === 'k' &&
                !event.isComposing
            ) {
                event.preventDefault();
                if (!open && document.activeElement instanceof HTMLElement) {
                    opener.current = document.activeElement;
                }
                setOpen((current) => !current);
            }
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [open]);

    useEffect(() => {
        if (!open) {
            cancelVoice();
            return;
        }
        const controller = new AbortController();
        request<Conversation[]>(conversationIndex.url(), {
            signal: controller.signal,
        })
            .then(setConversations)
            .catch(fail);
        return () => controller.abort();
    }, [open, fail, cancelVoice]);

    useEffect(() => () => cancelVoice(false), [cancelVoice]);

    useEffect(() => {
        if (!open || !pending || !conversation) return;
        const controller = new AbortController();
        const timer = window.setTimeout(() => {
            request<Conversation>(showConversation.url(conversation.id), {
                signal: controller.signal,
            })
                .then((updated) => {
                    setConversation(updated);
                    if (
                        !updated.messages?.some(
                            (message) => message.status === 'pending',
                        )
                    ) {
                        setNotice('Answer ready. Review the conversation.');
                    }
                })
                .catch(fail);
        }, 2000);
        return () => {
            controller.abort();
            window.clearTimeout(timer);
        };
    }, [open, pending, conversation, fail]);

    useEffect(() => {
        if (
            !open ||
            !scan ||
            (scan.status !== 'pending' && scan.status !== 'running')
        )
            return;
        const controller = new AbortController();
        const timer = window.setTimeout(() => {
            request<ScanResult>(showScan.url(scan.id), {
                signal: controller.signal,
            })
                .then((updated) => {
                    setScan(updated);
                    if (updated.status !== scan.status)
                        setNotice(`Scan ${updated.status}.`);
                })
                .catch(fail);
        }, 5000);
        return () => {
            controller.abort();
            window.clearTimeout(timer);
        };
    }, [open, scan, fail]);

    function startVoice(target: Mode) {
        setError('');
        const browser = window as SpeechWindow;
        const Constructor =
            browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
        if (!Constructor) {
            setError(
                'Speech recognition is unavailable in this browser. You can type instead.',
            );
            return;
        }
        const recognizer = new Constructor();
        speech.current = recognizer;
        recognizer.lang = document.documentElement.lang || 'en';
        recognizer.continuous = false;
        recognizer.interimResults = false;
        recognizer.onresult = (event) => {
            if (speech.current !== recognizer) return;
            const text = event.results[event.resultIndex]?.[0]?.transcript;
            if (!text) {
                setError(
                    'No speech was recognized. Try again or type your request.',
                );
                return;
            }
            if (target === 'ask') setQuestion(text);
            else if (target === 'do') setCommandSearch(text);
            else setPropertySearch(text);
            setNotice('Speech recognized. Review the text before continuing.');
        };
        recognizer.onerror = (event) => {
            if (speech.current !== recognizer) return;
            setError(
                `Speech recognition failed (${event.error}). You can type instead.`,
            );
        };
        recognizer.onend = () => {
            if (speech.current !== recognizer) return;
            speech.current = null;
            setListening(false);
            setNotice((current) =>
                current === 'Listening. Select Stop listening to stop.'
                    ? 'Listening stopped.'
                    : current,
            );
        };
        try {
            setListening(true);
            recognizer.start();
            setNotice('Listening. Select Stop listening to stop.');
        } catch (cause) {
            speech.current = null;
            setListening(false);
            fail(cause);
        }
    }

    async function send(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (sending.current || pending) return;
        const content = question.trim();
        if (!content) {
            setError('Enter a question.');
            questionInput.current?.focus();
            return;
        }
        sending.current = true;
        setBusy(true);
        setError('');
        setNotice('Sending your question.');
        try {
            const updated = await request<Conversation>(storeMessage.url(), {
                method: 'POST',
                body: JSON.stringify({
                    question: content,
                    conversation_id: conversation?.id ?? null,
                }),
            });
            setQuestion((current) =>
                current.trim() === content ? '' : current,
            );
            setConversation(updated);
            setConversations((current) =>
                [
                    updated,
                    ...current.filter((item) => item.id !== updated.id),
                ].slice(0, 50),
            );
            setNotice(
                'Preparing answer. You may close this window and return later.',
            );
        } catch (cause) {
            fail(cause);
        } finally {
            sending.current = false;
            setBusy(false);
        }
    }

    async function chooseConversation(value: string) {
        setError('');
        if (!value) {
            setConversation(null);
            return;
        }
        setBusy(true);
        try {
            setConversation(
                await request<Conversation>(
                    showConversation.url(Number(value)),
                ),
            );
            setNotice('Conversation loaded.');
        } catch (cause) {
            fail(cause);
        } finally {
            setBusy(false);
        }
    }

    async function runQuery(selectedKind: Kind, search = '') {
        const sequence = ++querySequence.current;
        setBusy(true);
        setError('');
        setResults(null);
        try {
            const result = await request<QueryResult>(
                query.url({ query: { kind: selectedKind, search } }),
            );
            if (sequence !== querySequence.current) return;
            setResults(result);
            setKind(selectedKind);
            cancelVoice();
            setMode('find');
            setNotice(
                `${result.results.length} results${result.has_more ? ', more available' : ''}.`,
            );
        } catch (cause) {
            if (sequence === querySequence.current) fail(cause);
        } finally {
            setBusy(false);
        }
    }

    async function findProperties(event?: FormEvent<HTMLFormElement>) {
        event?.preventDefault();
        setBusy(true);
        setError('');
        try {
            const result = await request<QueryResult>(
                query.url({
                    query: { kind: 'properties', search: propertySearch },
                }),
            );
            setProperties(result);
            setPropertyId('');
            setReview(null);
            setNotice(
                `${result.results.length} properties found${result.has_more ? ', refine the search for more' : ''}.`,
            );
        } catch (cause) {
            fail(cause);
        } finally {
            setBusy(false);
        }
    }

    async function reviewScan() {
        if (!propertyId) {
            setError('Select a property to scan.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            const preview = await request<ScanPreview>(
                previewScan.url(Number(propertyId)),
            );
            if (!globalThis.crypto?.randomUUID)
                throw new Error(
                    'A secure browser context is required to start a scan.',
                );
            setRequestKey(globalThis.crypto.randomUUID());
            setReview(preview);
            setScan(null);
            setNotice('Review the scan settings before starting.');
        } catch (cause) {
            fail(cause);
        } finally {
            setBusy(false);
        }
    }

    async function confirmScan() {
        if (!review || sending.current) return;
        sending.current = true;
        setBusy(true);
        setError('');
        try {
            const result = await request<ScanResult>(storeScan.url(), {
                method: 'POST',
                body: JSON.stringify({
                    property_id: review.property_id,
                    request_key: requestKey,
                    preview_fingerprint: review.fingerprint,
                }),
            });
            setScan(result);
            setReview(null);
            setNotice(`Scan ${result.status}.`);
        } catch (cause) {
            setError(
                `${cause instanceof Error ? cause.message : 'The scan request could not be confirmed.'} Check the scans list before starting a new scan. Retrying this confirmation uses the same request.`,
            );
        } finally {
            sending.current = false;
            setBusy(false);
        }
    }

    const voiceUnavailable = mode === 'find' && kind !== 'properties';

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="min-h-11 min-w-11 shrink-0"
                    title="Command center"
                    aria-label="Command center"
                    onClick={(event) => {
                        opener.current = event.currentTarget;
                    }}
                >
                    <SlidersHorizontal className="size-5" aria-hidden="true" />
                </Button>
            </DialogTrigger>
            <DialogContent
                className="flex h-[min(48rem,calc(100dvh-2rem))] max-h-[calc(100dvh-2rem)] flex-col gap-3 overflow-hidden sm:max-w-3xl"
                onOpenAutoFocus={(event) => {
                    if (voiceButton.current) {
                        event.preventDefault();
                        voiceButton.current.focus();
                    }
                }}
                onCloseAutoFocus={(event) => {
                    if (opener.current?.isConnected) {
                        event.preventDefault();
                        opener.current.focus();
                    }
                }}
            >
                <div className="shrink-0 pr-8">
                    <DialogTitle>Command center</DialogTitle>
                    <DialogDescription className="mt-2">
                        Ask questions, find records, or perform supported
                        actions. Open with Ctrl or Command + Shift + K.
                    </DialogDescription>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-1">
                    <button
                        ref={voiceButton}
                        type="button"
                        className={`${button} aria-disabled:opacity-60`}
                        aria-describedby={`${id}-voice-help`}
                        aria-disabled={voiceUnavailable}
                        onClick={() => {
                            if (voiceUnavailable) return;
                            if (listening) speech.current?.stop();
                            else startVoice(mode);
                        }}
                    >
                        {listening ? 'Stop listening' : 'Use voice'}
                    </button>
                    <p id={`${id}-voice-help`} className="mt-2 text-sm">
                        {voiceUnavailable
                            ? 'Voice input is available when finding properties. Select Properties to use it.'
                            : `Voice replaces the text in ${mode === 'ask' ? 'your question' : mode === 'find' ? 'property search' : 'command search'}. Review it before continuing; it is not submitted automatically.`}{' '}
                        Your browser may send audio to a speech provider.
                    </p>
                    <div className="my-3 flex flex-wrap gap-2">
                        {(['ask', 'find', 'do'] as const).map((value) => (
                            <button
                                key={value}
                                type="button"
                                className={button}
                                aria-pressed={mode === value}
                                onClick={() => {
                                    cancelVoice();
                                    setMode(value);
                                    setError('');
                                }}
                            >
                                {value === 'ask'
                                    ? 'Ask'
                                    : value === 'find'
                                      ? 'Find'
                                      : 'Do'}
                            </button>
                        ))}
                    </div>
                    {mode === 'ask' && (
                        <section aria-labelledby={`${id}-ask`}>
                            <h2
                                id={`${id}-ask`}
                                className="text-lg font-semibold"
                            >
                                Conversation
                            </h2>
                            <p className="mt-2 text-sm">
                                Questions and relevant permitted records are
                                sent to the configured AI provider. Answers use
                                up to 20 properties, active issues, and failed
                                scans; they are not complete totals. Do not
                                enter secrets.
                            </p>
                            <label
                                className="mt-3 block"
                                htmlFor={`${id}-history`}
                            >
                                Saved conversation
                            </label>
                            <select
                                id={`${id}-history`}
                                className={control}
                                value={conversation?.id ?? ''}
                                disabled={busy}
                                onChange={(event) =>
                                    void chooseConversation(event.target.value)
                                }
                            >
                                <option value="">New conversation</option>
                                {conversations.map((item) => (
                                    <option key={item.id} value={item.id}>
                                        {item.title}
                                    </option>
                                ))}
                            </select>
                            <ol className="my-4 space-y-3" aria-busy={pending}>
                                {conversation?.messages?.map((message) => (
                                    <li
                                        key={message.id}
                                        className="rounded-md border border-slate-500 p-3 dark:border-slate-400"
                                    >
                                        <p className="font-semibold">
                                            {message.role === 'user'
                                                ? 'You'
                                                : 'Command center'}
                                        </p>
                                        <p className="mt-1 [overflow-wrap:anywhere] whitespace-pre-wrap">
                                            {message.status === 'pending'
                                                ? 'Preparing answer...'
                                                : message.content}
                                        </p>
                                        {message.sources?.map((source) => (
                                            <details
                                                key={source.id}
                                                className="mt-2"
                                            >
                                                <summary className="cursor-pointer">
                                                    Evidence: {source.label}
                                                </summary>
                                                <ul className="ml-5 list-disc">
                                                    {source.data.results.map(
                                                        (item) => (
                                                            <li key={item.id}>
                                                                <a
                                                                    className="underline"
                                                                    href={
                                                                        item.url
                                                                    }
                                                                >
                                                                    {itemLabel(
                                                                        item,
                                                                    )}
                                                                </a>
                                                                {item.property
                                                                    ? ` — ${item.property}`
                                                                    : ''}
                                                                {item.status
                                                                    ? ` (${item.status})`
                                                                    : ''}
                                                            </li>
                                                        ),
                                                    )}
                                                </ul>
                                                {source.data.has_more && (
                                                    <p>
                                                        Additional records are
                                                        not included.
                                                    </p>
                                                )}
                                            </details>
                                        ))}
                                    </li>
                                ))}
                            </ol>
                            <form onSubmit={send} className="space-y-2">
                                <label htmlFor={`${id}-question`}>
                                    Your question
                                </label>
                                <textarea
                                    id={`${id}-question`}
                                    ref={questionInput}
                                    className={control}
                                    rows={3}
                                    required
                                    maxLength={2000}
                                    value={question}
                                    onChange={(event) =>
                                        setQuestion(event.target.value)
                                    }
                                />
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="submit"
                                        className={button}
                                        disabled={busy || pending}
                                    >
                                        Send question
                                    </button>
                                </div>
                            </form>
                        </section>
                    )}
                    {mode === 'find' && (
                        <section aria-labelledby={`${id}-find`}>
                            <h2
                                id={`${id}-find`}
                                className="text-lg font-semibold"
                            >
                                Find records
                            </h2>
                            <label
                                className="mt-3 block"
                                htmlFor={`${id}-kind`}
                            >
                                Dataset
                            </label>
                            <select
                                id={`${id}-kind`}
                                className={control}
                                value={kind}
                                onChange={(event) => {
                                    cancelVoice();
                                    querySequence.current++;
                                    setResults(null);
                                    setKind(event.target.value as Kind);
                                }}
                            >
                                <option value="properties">Properties</option>
                                <option value="active_issues">
                                    Active issues
                                </option>
                                <option value="failed_scans">
                                    Failed scans
                                </option>
                            </select>
                            {kind === 'properties' && (
                                <>
                                    <label
                                        className="mt-3 block"
                                        htmlFor={`${id}-search`}
                                    >
                                        Property name or URL
                                    </label>
                                    <input
                                        id={`${id}-search`}
                                        className={control}
                                        value={propertySearch}
                                        onChange={(event) =>
                                            setPropertySearch(
                                                event.target.value,
                                            )
                                        }
                                    />
                                </>
                            )}
                            <div className="mt-3 flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    className={button}
                                    disabled={busy}
                                    onClick={() =>
                                        void runQuery(
                                            kind,
                                            kind === 'properties'
                                                ? propertySearch
                                                : '',
                                        )
                                    }
                                >
                                    Find records
                                </button>
                            </div>
                            {results && (
                                <>
                                    <ul className="mt-4 space-y-2">
                                        {results.results.map((item) => (
                                            <li
                                                key={item.id}
                                                className="rounded border border-slate-500 p-3 dark:border-slate-400"
                                            >
                                                <a
                                                    className="underline"
                                                    href={item.url}
                                                >
                                                    {itemLabel(item)}
                                                </a>
                                                {item.property && (
                                                    <p>{item.property}</p>
                                                )}
                                                {item.description && (
                                                    <p>{item.description}</p>
                                                )}
                                                {item.status && (
                                                    <p>Status: {item.status}</p>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                    {results.results.length === 0 && (
                                        <p className="mt-3">
                                            No matching records.
                                        </p>
                                    )}
                                    {results.has_more && (
                                        <p className="mt-3">
                                            Only the first 20 records are shown.
                                        </p>
                                    )}
                                </>
                            )}
                        </section>
                    )}
                    {mode === 'do' && (
                        <section aria-labelledby={`${id}-do`}>
                            <h2
                                id={`${id}-do`}
                                className="text-lg font-semibold"
                            >
                                Commands
                            </h2>
                            <p className="mt-3">Search commands</p>
                            <Command label="Search commands">
                                <CommandInput
                                    value={commandSearch}
                                    onValueChange={setCommandSearch}
                                />
                                <CommandList>
                                    <CommandEmpty>
                                        No matching commands.
                                    </CommandEmpty>
                                    <CommandItem
                                        value="start standard scan"
                                        onSelect={() => {
                                            setReview(null);
                                            setScan(null);
                                            void findProperties();
                                        }}
                                    >
                                        Start standard scan
                                    </CommandItem>
                                    <CommandItem
                                        value="show properties"
                                        onSelect={() =>
                                            void runQuery('properties')
                                        }
                                    >
                                        Show properties
                                    </CommandItem>
                                    <CommandItem
                                        value="show active issues"
                                        onSelect={() =>
                                            void runQuery('active_issues')
                                        }
                                    >
                                        Show active issues
                                    </CommandItem>
                                    <CommandItem
                                        value="show failed scans"
                                        onSelect={() =>
                                            void runQuery('failed_scans')
                                        }
                                    >
                                        Show failed scans
                                    </CommandItem>
                                </CommandList>
                            </Command>
                            {properties && !review && !scan && (
                                <>
                                    <form
                                        className="mt-4 space-y-2"
                                        onSubmit={(event) =>
                                            void findProperties(event)
                                        }
                                    >
                                        <label
                                            htmlFor={`${id}-property-search`}
                                        >
                                            Find a property to scan
                                        </label>
                                        <input
                                            id={`${id}-property-search`}
                                            className={control}
                                            value={propertySearch}
                                            onChange={(event) =>
                                                setPropertySearch(
                                                    event.target.value,
                                                )
                                            }
                                        />
                                        <button
                                            type="submit"
                                            className={button}
                                            disabled={busy}
                                        >
                                            Search properties
                                        </button>
                                    </form>
                                    <label
                                        className="mt-3 block"
                                        htmlFor={`${id}-property`}
                                    >
                                        Property
                                    </label>
                                    <select
                                        id={`${id}-property`}
                                        className={control}
                                        value={propertyId}
                                        onChange={(event) =>
                                            setPropertyId(event.target.value)
                                        }
                                    >
                                        <option value="">
                                            Select a property
                                        </option>
                                        {properties.results.map((property) => (
                                            <option
                                                key={property.id}
                                                value={property.id}
                                            >
                                                {property.name} —{' '}
                                                {property.base_url}
                                            </option>
                                        ))}
                                    </select>
                                    {properties.has_more && (
                                        <p>
                                            Refine your search to see additional
                                            properties.
                                        </p>
                                    )}
                                    <button
                                        type="button"
                                        className={`${button} mt-3`}
                                        disabled={busy}
                                        onClick={() => void reviewScan()}
                                    >
                                        Review scan
                                    </button>
                                </>
                            )}
                            {review && (
                                <div className="mt-4 rounded-md border border-slate-500 p-3 dark:border-slate-400">
                                    <h3 className="font-semibold">
                                        Review standard scan
                                    </h3>
                                    <p>Property: {review.name}</p>
                                    <p>URL: {review.base_url}</p>
                                    <p>
                                        Maximum pages:{' '}
                                        {review.settings.max_pages}; maximum
                                        depth: {review.settings.max_depth}
                                    </p>
                                    <p>
                                        Discover sitemap:{' '}
                                        {review.settings.discover_sitemap
                                            ? 'Yes'
                                            : 'No'}
                                        ; standard:{' '}
                                        {review.settings.wcag_version}
                                    </p>
                                    {(
                                        [
                                            [
                                                'Include patterns',
                                                review.settings
                                                    .include_patterns,
                                            ],
                                            [
                                                'Exclude patterns',
                                                review.settings
                                                    .exclude_patterns,
                                            ],
                                            [
                                                'Ordered URLs',
                                                review.settings.ordered_urls,
                                            ],
                                        ] as const
                                    ).map(([label, values]) => (
                                        <div
                                            key={label}
                                            className="[overflow-wrap:anywhere]"
                                        >
                                            <p>{label}:</p>
                                            {values.length ? (
                                                <ul className="ml-5 list-disc">
                                                    {values.map(
                                                        (value, index) => (
                                                            <li
                                                                key={`${index}-${value}`}
                                                            >
                                                                {value}
                                                            </li>
                                                        ),
                                                    )}
                                                </ul>
                                            ) : (
                                                <p>None</p>
                                            )}
                                        </div>
                                    ))}
                                    <div className="mt-3 flex flex-wrap gap-2">
                                        <button
                                            type="button"
                                            className={button}
                                            disabled={busy}
                                            onClick={() => void confirmScan()}
                                        >
                                            Confirm and start scan
                                        </button>
                                        <button
                                            type="button"
                                            className={button}
                                            disabled={busy}
                                            onClick={() => setReview(null)}
                                        >
                                            Cancel
                                        </button>
                                    </div>
                                </div>
                            )}
                            {scan && (
                                <div className="mt-4 rounded-md border border-slate-500 p-3 dark:border-slate-400">
                                    <p>
                                        Scan #{scan.id}: {scan.status}
                                    </p>
                                    <a className="underline" href={scan.url}>
                                        View scan details
                                    </a>
                                    <button
                                        type="button"
                                        className={`${button} ml-3`}
                                        onClick={() => {
                                            setScan(null);
                                            setProperties(null);
                                        }}
                                    >
                                        Start another scan
                                    </button>
                                </div>
                            )}
                        </section>
                    )}
                </div>
                <div className="shrink-0 border-t pt-2">
                    <p role="status" aria-atomic="true" className="text-sm">
                        {busy ? 'Working...' : notice}
                    </p>
                    {error && (
                        <p
                            role="alert"
                            className="mt-2 rounded border border-current p-2"
                        >
                            {error}
                        </p>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
