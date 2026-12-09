import { MessageCircle, X } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { index, show, store } from '@/routes/insights';

type Source = { id: string; label: string; url: string };
type Message = {
    id: number;
    role: 'user' | 'assistant';
    status: 'pending' | 'completed' | 'failed';
    content: string | null;
    sources: Source[] | null;
};
type Conversation = {
    id: number;
    title: string;
    property_id: number | null;
    messages?: Message[];
};
type ChatIndex = {
    conversations: Conversation[];
    properties: { id: number; name: string }[];
};

class ChatRequestError extends Error {
    constructor(
        message: string,
        public readonly questionError = false,
    ) {
        super(message);
    }
}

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
        if (response.status === 422) {
            const body = await response.json();
            const question = body.errors?.question?.[0];
            throw new ChatRequestError(
                typeof question === 'string'
                    ? question
                    : typeof body.message === 'string'
                      ? body.message
                      : 'Check your question and selected property.',
                typeof question === 'string',
            );
        }
        throw new ChatRequestError(
            response.status === 401 || response.status === 419
                ? 'Your session expired. Refresh the page and sign in again.'
                : response.status === 403
                  ? 'Agency administrator access is required.'
                  : response.status === 429
                    ? 'Too many questions. Wait a minute and try again.'
                    : 'Unable to load agency insights. Try again.',
        );
    }
    return response.json();
}

const control =
    'min-h-11 min-w-0 max-w-full rounded-md border border-slate-500 bg-white px-3 py-2 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current disabled:opacity-60 dark:border-slate-400 dark:bg-slate-900 dark:text-slate-50';

export function AgencyInsightsChat() {
    const id = useId();
    const dialog = useRef<HTMLDialogElement>(null);
    const launcher = useRef<HTMLButtonElement>(null);
    const questionInput = useRef<HTMLTextAreaElement>(null);
    const errorSummary = useRef<HTMLParagraphElement>(null);
    const transcript = useRef<HTMLDivElement>(null);
    const followLatest = useRef(true);
    const focusError = useRef(true);
    const sending = useRef(false);
    const [open, setOpen] = useState(false);
    const [data, setData] = useState<ChatIndex>({
        conversations: [],
        properties: [],
    });
    const [conversation, setConversation] = useState<Conversation | null>(null);
    const [propertyId, setPropertyId] = useState('');
    const [question, setQuestion] = useState('');
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [outgoing, setOutgoing] = useState<{
        content: string;
        failed: boolean;
    } | null>(null);
    const [error, setError] = useState('');
    const [questionError, setQuestionError] = useState(false);
    const [announcement, setAnnouncement] = useState('');
    const lastAnnounced = useRef<number | null>(null);
    const activeConversationId = conversation?.id;
    const pending =
        conversation?.messages?.some(
            (message) => message.status === 'pending',
        ) ?? false;
    const waiting = pending || submitting;

    const receiveConversation = useCallback((result: Conversation) => {
        setConversation(result);
        setPropertyId(
            result.property_id === null ? '' : String(result.property_id),
        );
        const answer = result.messages?.findLast(
            (message) => message.role === 'assistant',
        );
        if (answer?.status === 'failed') {
            focusError.current = false;
            setAnnouncement(
                'Answer could not be prepared. Review the error message.',
            );
            setError(
                answer.content ?? 'Unable to prepare an answer. Try again.',
            );
            const originalQuestion = result.messages?.findLast(
                (message) => message.role === 'user',
            )?.content;
            setQuestion((current) => current || originalQuestion || '');
        } else if (
            answer?.status === 'completed' &&
            dialog.current?.open &&
            lastAnnounced.current !== answer.id
        ) {
            lastAnnounced.current = answer.id;
            setAnnouncement('Answer ready in Conversation.');
        }
    }, []);

    function reportError(cause: unknown, shouldFocus = true) {
        if (cause instanceof DOMException && cause.name === 'AbortError')
            return;
        focusError.current = shouldFocus;
        setAnnouncement(
            shouldFocus
                ? ''
                : 'Conversation could not be updated. Review the error message.',
        );
        setError(
            cause instanceof Error
                ? cause.message
                : 'Unable to load agency insights. Try again.',
        );
        setQuestionError(
            cause instanceof ChatRequestError && cause.questionError,
        );
    }

    useEffect(() => {
        if (!error || !dialog.current?.open || !focusError.current) return;
        if (questionError) questionInput.current?.focus();
        else errorSummary.current?.focus();
    }, [error, questionError]);

    useEffect(() => {
        if (!open || !waiting || error) return;
        const timer = window.setTimeout(
            () =>
                setAnnouncement(
                    'Preparing answer. You can close this window and return later.',
                ),
            2000,
        );
        return () => window.clearTimeout(timer);
    }, [open, waiting, error]);

    useEffect(() => {
        const node = transcript.current;
        if (
            !open ||
            !node ||
            !followLatest.current ||
            node.contains(document.activeElement)
        )
            return;
        node.scrollTop = node.scrollHeight;
    }, [open, conversation, outgoing, submitting, loading]);

    useEffect(() => {
        if (
            !open ||
            loading ||
            !pending ||
            error ||
            activeConversationId === undefined
        )
            return;
        const conversationId = activeConversationId;
        const controller = new AbortController();
        let timer: number;
        async function poll() {
            try {
                const updated = await request<Conversation>(
                    show.url(conversationId),
                    { signal: controller.signal },
                );
                if (controller.signal.aborted) return;
                receiveConversation(updated);
                const answer = updated.messages?.findLast(
                    (message) => message.role === 'assistant',
                );
                if (answer?.status === 'pending') {
                    timer = window.setTimeout(poll, 2000);
                }
            } catch (cause) {
                reportError(cause, false);
            }
        }
        timer = window.setTimeout(poll, 1500);
        return () => {
            controller.abort();
            window.clearTimeout(timer);
        };
    }, [
        open,
        loading,
        pending,
        activeConversationId,
        error,
        receiveConversation,
    ]);

    async function loadConversation(conversationId: number) {
        const result = await request<Conversation>(show.url(conversationId));
        receiveConversation(result);
    }

    async function refresh() {
        setLoading(true);
        setAnnouncement('Loading saved conversations...');
        setError('');
        setQuestionError(false);
        try {
            const result = await request<ChatIndex>(index.url());
            setData(result);
            setAnnouncement('Saved conversations loaded.');
            if (conversation) await loadConversation(conversation.id);
        } catch (cause) {
            reportError(cause);
        } finally {
            setLoading(false);
        }
    }

    async function selectConversation(value: string) {
        setError('');
        setAnnouncement('');
        setQuestionError(false);
        setOutgoing(null);
        followLatest.current = true;
        if (!value) {
            setConversation(null);
            setPropertyId('');
            return;
        }
        setLoading(true);
        setAnnouncement('Loading conversation...');
        try {
            await loadConversation(Number(value));
            setAnnouncement('Conversation loaded.');
        } catch (cause) {
            reportError(cause);
        } finally {
            setLoading(false);
        }
    }

    async function send(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (sending.current || pending || loading) return;
        const submittedQuestion = question;
        sending.current = true;
        followLatest.current = true;
        questionInput.current?.focus({ preventScroll: true });
        setSubmitting(true);
        setOutgoing({ content: submittedQuestion, failed: false });
        setQuestion('');
        setError('');
        setQuestionError(false);
        setAnnouncement('');
        try {
            const result = await request<{
                conversation_id: number;
                conversation: Conversation;
            }>(store.url(), {
                method: 'POST',
                body: JSON.stringify({
                    question: submittedQuestion,
                    conversation_id: conversation?.id ?? null,
                    property_id: propertyId ? Number(propertyId) : null,
                }),
            });
            setOutgoing(null);
            receiveConversation(result.conversation);
            setData((current) => ({
                ...current,
                conversations: [
                    result.conversation,
                    ...current.conversations.filter(
                        (item) => item.id !== result.conversation_id,
                    ),
                ].slice(0, 50),
            }));
        } catch (cause) {
            setOutgoing({ content: submittedQuestion, failed: true });
            setQuestion((current) => current || submittedQuestion);
            reportError(cause);
        } finally {
            sending.current = false;
            setSubmitting(false);
        }
    }

    function close() {
        dialog.current?.close();
    }

    return (
        <>
            <button
                ref={launcher}
                type="button"
                className="fixed right-4 bottom-4 z-40 flex min-h-12 min-w-12 items-center justify-center rounded-full border border-slate-500 bg-slate-900 text-white shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:border-slate-400 dark:bg-slate-50 dark:text-slate-900 dark:focus-visible:outline-slate-50"
                aria-label="Open agency insights"
                aria-haspopup="dialog"
                aria-controls={`${id}-dialog`}
                onClick={() => {
                    dialog.current?.showModal();
                    setOpen(true);
                    questionInput.current?.focus();
                    void refresh();
                }}
            >
                <MessageCircle aria-hidden="true" className="size-6" />
            </button>
            <dialog
                ref={dialog}
                id={`${id}-dialog`}
                aria-labelledby={`${id}-title`}
                aria-describedby={`${id}-description`}
                className="fixed inset-auto right-4 bottom-4 m-0 h-[min(52rem,calc(100dvh-2rem))] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-xl border border-slate-500 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-black/40 open:flex open:flex-col dark:border-slate-400 dark:bg-slate-900 dark:text-slate-50"
                onClose={() => {
                    setOpen(false);
                    setAnnouncement('');
                    launcher.current?.focus();
                }}
            >
                <div className="max-h-[30dvh] shrink-0 overflow-y-auto border-b border-slate-500 p-4 dark:border-slate-400">
                    <div className="flex items-center justify-between gap-3">
                        <h2
                            id={`${id}-title`}
                            className="text-xl font-semibold"
                        >
                            Agency insights
                        </h2>
                        <button
                            type="button"
                            className={control}
                            aria-label="Close agency insights"
                            onClick={close}
                        >
                            <X aria-hidden="true" className="size-5" />
                        </button>
                    </div>
                    <p id={`${id}-description`} className="mt-2 text-sm">
                        Ask about your agency&apos;s properties, issues, trends,
                        and accessibility guidance, then ask follow-up
                        questions. Conversations are saved privately for your
                        account.
                    </p>
                    <details className="mt-2 text-sm">
                        <summary className="min-h-6 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2">
                            Privacy and AI guidance
                        </summary>
                        <p id={`${id}-privacy`} className="mt-2 text-sm">
                            Questions and relevant agency data are sent to the
                            configured AI provider. Do not enter secrets or
                            personal information. AI insights may be incomplete;
                            verify cited sources.
                        </p>
                    </details>
                    <div className="mt-4 flex flex-col gap-2">
                        <label htmlFor={`${id}-history`}>
                            Saved conversation
                        </label>
                        <select
                            id={`${id}-history`}
                            className={control}
                            value={conversation?.id ?? ''}
                            disabled={loading || submitting}
                            onChange={(event) =>
                                void selectConversation(event.target.value)
                            }
                        >
                            <option value="">New conversation</option>
                            {data.conversations.map((item) => (
                                <option key={item.id} value={item.id}>
                                    {item.title}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="mt-3 flex flex-col gap-2">
                        <label htmlFor={`${id}-property`}>Property scope</label>
                        <select
                            id={`${id}-property`}
                            name="property_id"
                            form={`${id}-form`}
                            className={control}
                            value={propertyId}
                            disabled={
                                Boolean(conversation) || loading || submitting
                            }
                            onChange={(event) =>
                                setPropertyId(event.target.value)
                            }
                        >
                            <option value="">All agency properties</option>
                            {data.properties.map((property) => (
                                <option key={property.id} value={property.id}>
                                    {property.name}
                                </option>
                            ))}
                        </select>
                        {conversation && (
                            <p className="text-sm">
                                Start a new conversation to change property
                                scope.
                            </p>
                        )}
                    </div>
                </div>
                <div
                    ref={transcript}
                    role="region"
                    aria-labelledby={`${id}-conversation`}
                    tabIndex={0}
                    className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 focus-visible:outline-2 focus-visible:-outline-offset-2"
                    onScroll={(event) => {
                        const node = event.currentTarget;
                        followLatest.current =
                            node.scrollHeight -
                                node.scrollTop -
                                node.clientHeight <
                            48;
                    }}
                >
                    <h3
                        id={`${id}-conversation`}
                        className="text-lg font-semibold"
                    >
                        Conversation
                    </h3>
                    <ol aria-busy={waiting} className="mt-3 space-y-4">
                        {conversation?.messages?.map((message) => (
                            <li
                                key={message.id}
                                className={`max-w-full min-w-0 rounded-lg border border-slate-500 p-3 dark:border-slate-400 ${
                                    message.role === 'user'
                                        ? 'ml-6 bg-slate-100 dark:bg-slate-800'
                                        : 'mr-6'
                                }`}
                            >
                                <p className="font-semibold">
                                    {message.role === 'user'
                                        ? 'You'
                                        : 'Agency insights'}
                                </p>
                                <p className="mt-1 [overflow-wrap:anywhere] whitespace-pre-wrap">
                                    {message.status === 'pending'
                                        ? 'Thinking about your question...'
                                        : message.content}
                                </p>
                                {Boolean(message.sources?.length) && (
                                    <ul className="mt-2 list-disc pl-5">
                                        {message.sources?.map((source) => (
                                            <li key={source.id}>
                                                <a
                                                    href={source.url}
                                                    className="inline-block min-h-6 max-w-full [overflow-wrap:anywhere] underline focus-visible:outline-2 focus-visible:outline-offset-2"
                                                    onClick={close}
                                                >
                                                    {source.label}
                                                </a>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </li>
                        ))}
                        {outgoing && (
                            <li className="ml-6 min-w-0 rounded-lg border border-slate-500 bg-slate-100 p-3 dark:border-slate-400 dark:bg-slate-800">
                                <p className="font-semibold">You</p>
                                <p className="mt-1 [overflow-wrap:anywhere] whitespace-pre-wrap">
                                    {outgoing.content}
                                </p>
                                <p className="mt-2 text-sm">
                                    {outgoing.failed
                                        ? 'Not sent. Edit your question below to retry.'
                                        : 'Sending...'}
                                </p>
                            </li>
                        )}
                        {submitting && (
                            <li className="mr-6 rounded-lg border border-slate-500 p-3 dark:border-slate-400">
                                <p className="font-semibold">Agency insights</p>
                                <p className="mt-1">
                                    Thinking about your question...
                                </p>
                            </li>
                        )}
                    </ol>
                    {!conversation?.messages?.length && !outgoing && (
                        <div className="mt-3 space-y-2">
                            <p>What would you like to explore?</p>
                            {[
                                'Which properties need attention first, and why?',
                                'What accessibility trends should we watch?',
                                'Which issues could we fix quickly?',
                            ].map((suggestion) => (
                                <button
                                    key={suggestion}
                                    type="button"
                                    className={`${control} block w-full text-left`}
                                    disabled={loading}
                                    onClick={() => {
                                        setQuestion(suggestion);
                                        questionInput.current?.focus();
                                    }}
                                >
                                    {suggestion}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <div className="max-h-[45dvh] shrink-0 overflow-y-auto border-t border-slate-500 p-4 dark:border-slate-400">
                    <p
                        role="status"
                        aria-atomic="true"
                        className="mt-3 text-sm"
                    >
                        {announcement}
                    </p>
                    {error && (
                        <div className="mt-3">
                            <p
                                ref={errorSummary}
                                id={`${id}-error`}
                                tabIndex={-1}
                                className="rounded border border-current p-3 focus-visible:outline-2"
                            >
                                {error}
                            </p>
                            <button
                                type="button"
                                className={`${control} mt-2`}
                                disabled={loading || submitting}
                                onClick={() => void refresh()}
                            >
                                Reload conversation
                            </button>
                        </div>
                    )}
                    <form
                        id={`${id}-form`}
                        action={store.url()}
                        method="post"
                        aria-label="Ask agency insights"
                        className="mt-4 flex flex-col gap-2"
                        onSubmit={send}
                    >
                        <label htmlFor={`${id}-question`} className="mt-2">
                            Your question (required)
                        </label>
                        <p id={`${id}-help`} className="text-sm">
                            Up to 2,000 characters. Enter adds a new line;
                            select Send to ask.
                            {waiting &&
                                ' You can draft a follow-up while your answer is prepared.'}
                        </p>
                        <textarea
                            ref={questionInput}
                            id={`${id}-question`}
                            name="question"
                            required
                            maxLength={2000}
                            rows={2}
                            className={`${control} w-full resize-y`}
                            value={question}
                            aria-invalid={questionError || undefined}
                            aria-describedby={`${id}-help ${id}-privacy${questionError ? ` ${id}-error` : ''}`}
                            onChange={(event) => {
                                setQuestion(event.target.value);
                                if (questionError) {
                                    setQuestionError(false);
                                    setError('');
                                }
                            }}
                        />
                        <button
                            type="submit"
                            className={control}
                            disabled={loading || submitting || pending}
                        >
                            {submitting || pending
                                ? 'Preparing answer...'
                                : 'Send question'}
                        </button>
                    </form>
                </div>
            </dialog>
        </>
    );
}
