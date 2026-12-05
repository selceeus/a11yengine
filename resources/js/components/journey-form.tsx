import { Link, useForm } from '@inertiajs/react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type {
    JourneyAction,
    JourneyFormData,
    JourneyProperty,
    JourneyStep,
} from '@/types/journey';

type Props = {
    properties: JourneyProperty[];
    initialData: JourneyFormData;
    method: 'post' | 'patch';
    url: string;
    submitLabel: string;
};

const actionLabels: Record<JourneyAction, string> = {
    visit: 'Visit a URL',
    click: 'Click an element',
    fill: 'Fill a field',
    select: 'Select an option',
    check: 'Check or uncheck',
    press: 'Press a key',
    submit: 'Submit a form',
    wait_for: 'Wait for an element',
};

export function newJourneyStep(): JourneyStep {
    return {
        label: '',
        url: '',
        action: 'visit',
        selector: '',
        value: '',
        clear_value: false,
        is_sensitive: false,
        audit_after: true,
        timeout_ms: 10000,
        has_saved_value: false,
    };
}

export default function JourneyForm({
    properties,
    initialData,
    method,
    url,
    submitLabel,
}: Props) {
    const { data, setData, transform, post, patch, processing, errors } =
        useForm<JourneyFormData>(initialData);
    const prefix = useId();
    const formRef = useRef<HTMLFormElement>(null);
    const nextKey = useRef(initialData.steps.length);
    const [keys, setKeys] = useState(() =>
        initialData.steps.map((_, index) => index),
    );
    const [errorKeys, setErrorKeys] = useState<number[]>([]);
    const pendingFocus = useRef<string | null>(null);
    const [announcement, setAnnouncement] = useState('');
    const [permissionError, setPermissionError] = useState('');
    const [errorAttempt, setErrorAttempt] = useState(0);
    const allErrors = errors as Record<string, string | undefined>;
    const selectedProperty = properties.find(
        (property) => String(property.id) === data.property_id,
    );
    const canManageActions = selectedProperty?.can_manage_actions ?? false;
    const hasActions = data.steps.some((step) => step.action !== 'visit');
    const stepsReadOnly =
        method === 'patch' &&
        initialData.steps.some((step) => step.action !== 'visit') &&
        !canManageActions;

    useLayoutEffect(() => {
        if (pendingFocus.current) {
            document.getElementById(pendingFocus.current)?.focus();
            pendingFocus.current = null;
        }
    }, [data.steps]);

    useLayoutEffect(() => {
        if (errorAttempt > 0) {
            formRef.current
                ?.querySelector<HTMLElement>('[aria-invalid="true"]')
                ?.focus();
        }
    }, [errorAttempt]);

    function stepId(key: number, field: string) {
        return `${prefix}-step-${key}-${field}`;
    }

    function replaceSteps(steps: JourneyStep[]) {
        setData({ ...data, steps, actions_acknowledged: false });
        setPermissionError('');
    }

    function addStep() {
        const key = nextKey.current++;
        setKeys([...keys, key]);
        pendingFocus.current = stepId(key, 'label');
        replaceSteps([...data.steps, newJourneyStep()]);
        setAnnouncement(`Step ${data.steps.length + 1} added.`);
    }

    function removeStep(index: number) {
        if (data.steps.length <= 1) return;
        const nextKeys = keys.filter((_, i) => i !== index);
        setKeys(nextKeys);
        pendingFocus.current = stepId(
            nextKeys[Math.min(index, nextKeys.length - 1)],
            'label',
        );
        replaceSteps(data.steps.filter((_, i) => i !== index));
        setAnnouncement(
            `Step ${index + 1} removed. ${nextKeys.length} ${nextKeys.length === 1 ? 'step' : 'steps'} remaining.`,
        );
    }

    function moveStep(index: number, direction: 'up' | 'down') {
        const swap = direction === 'up' ? index - 1 : index + 1;
        if (swap < 0 || swap >= data.steps.length) return;
        const next = [...data.steps];
        const nextKeys = [...keys];
        [next[index], next[swap]] = [next[swap], next[index]];
        [nextKeys[index], nextKeys[swap]] = [nextKeys[swap], nextKeys[index]];
        setKeys(nextKeys);
        const focusDirection =
            (direction === 'up' && swap === 0) ||
            (direction === 'down' && swap === next.length - 1)
                ? direction === 'up'
                    ? 'down'
                    : 'up'
                : direction;
        pendingFocus.current = stepId(nextKeys[swap], focusDirection);
        replaceSteps(next);
        setAnnouncement(`Step ${index + 1} moved to position ${swap + 1}.`);
    }

    function updateStep(index: number, changes: Partial<JourneyStep>) {
        const next = [...data.steps];
        next[index] = { ...next[index], ...changes };
        replaceSteps(next);
    }

    function changeAction(index: number, action: JourneyAction) {
        const hasSavedValue =
            data.steps[index].has_saved_value &&
            data.steps[index].saved_action === action;
        updateStep(index, {
            action,
            value: '',
            clear_value: false,
            is_sensitive: action === 'fill',
            ...(action === 'check' && !hasSavedValue ? { value: 'true' } : {}),
        });
    }

    function submit(e: React.FormEvent) {
        e.preventDefault();
        if (hasActions && !canManageActions && !stepsReadOnly) {
            setPermissionError(
                'Only a property administrator can configure actions. Remove the action steps or choose a property you administer.',
            );
            return;
        }

        const submittedKeys = [...keys];
        transform((values) => {
            if (stepsReadOnly) {
                return {
                    name: values.name,
                    description: values.description,
                };
            }

            return {
                ...values,
                steps: values.steps.map((step) => ({
                    ...(step.id !== undefined ? { id: step.id } : {}),
                    label: step.label,
                    url: step.url,
                    action: step.action,
                    selector: step.selector,
                    value: step.value,
                    clear_value: step.clear_value,
                    is_sensitive: step.is_sensitive,
                    audit_after: hasActions ? step.audit_after : true,
                    timeout_ms: step.timeout_ms,
                })),
            };
        });
        const options = {
            onError: () => {
                setErrorKeys(submittedKeys);
                setErrorAttempt((attempt) => attempt + 1);
            },
        };
        if (method === 'post') post(url, options);
        else patch(url, options);
    }

    return (
        <form ref={formRef} onSubmit={submit} className="max-w-2xl space-y-5">
            <div className="grid gap-2">
                <Label htmlFor={`${prefix}-name`}>
                    Journey name (required)
                </Label>
                <Input
                    id={`${prefix}-name`}
                    value={data.name}
                    onChange={(e) => setData('name', e.target.value)}
                    placeholder="e.g. Marketing funnel"
                    required
                    autoFocus
                    aria-invalid={!!errors.name}
                    aria-describedby={
                        errors.name ? `${prefix}-name-error` : undefined
                    }
                />
                <InputError id={`${prefix}-name-error`} message={errors.name} />
            </div>
            <div className="grid gap-2">
                <Label htmlFor={`${prefix}-property`}>
                    Property (required)
                </Label>
                <Select
                    value={data.property_id}
                    disabled={method === 'patch'}
                    required
                    onValueChange={(value) => {
                        setData({
                            ...data,
                            property_id: value,
                            actions_acknowledged: false,
                        });
                        setPermissionError('');
                    }}
                >
                    <SelectTrigger
                        id={`${prefix}-property`}
                        aria-invalid={!!errors.property_id}
                        aria-describedby={
                            errors.property_id
                                ? `${prefix}-property-error`
                                : undefined
                        }
                    >
                        <SelectValue placeholder="Select a property…" />
                    </SelectTrigger>
                    <SelectContent>
                        {properties.map((property) => (
                            <SelectItem
                                key={property.id}
                                value={String(property.id)}
                            >
                                {property.name}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <InputError
                    id={`${prefix}-property-error`}
                    message={errors.property_id}
                />
            </div>
            <div className="grid gap-2">
                <Label htmlFor={`${prefix}-description`}>
                    Description{' '}
                    <span className="text-muted-foreground">(optional)</span>
                </Label>
                <Textarea
                    id={`${prefix}-description`}
                    value={data.description}
                    onChange={(e) => setData('description', e.target.value)}
                    placeholder="Brief description of this journey"
                    rows={2}
                    aria-invalid={!!errors.description}
                    aria-describedby={
                        errors.description
                            ? `${prefix}-description-error`
                            : undefined
                    }
                />
                <InputError
                    id={`${prefix}-description-error`}
                    message={errors.description}
                />
            </div>
            {stepsReadOnly ? (
                <section aria-labelledby={`${prefix}-steps-heading`}>
                    <h2
                        id={`${prefix}-steps-heading`}
                        className="text-sm font-medium"
                    >
                        Steps
                    </h2>
                    <p className="mt-2 text-sm text-muted-foreground">
                        Only a property administrator can change this journey's
                        actions. You can still update its name and description.
                    </p>
                    <ol className="mt-2 list-inside list-decimal text-sm">
                        {data.steps.map((step, index) => (
                            <li key={keys[index]}>
                                {step.label} — {actionLabels[step.action]}
                            </li>
                        ))}
                    </ol>
                </section>
            ) : (
                <fieldset
                    className="grid gap-3"
                    aria-describedby={
                        errors.steps ? `${prefix}-steps-error` : undefined
                    }
                >
                    <legend className="text-sm font-medium">Steps</legend>
                    <p className="text-sm text-muted-foreground">
                        Interactive journeys must start with a visit to the
                        property origin. Only property administrators can
                        configure actions.
                    </p>
                    <InputError
                        id={`${prefix}-steps-error`}
                        message={errors.steps}
                    />
                    {data.steps.map((step, index) => {
                        const key = keys[index];
                        const errorIndex = errorKeys.indexOf(key);
                        const error = (field: string) =>
                            allErrors[`steps.${errorIndex}.${field}`];
                        const id = (field: string) => stepId(key, field);
                        const hasSavedValue =
                            step.has_saved_value &&
                            step.action === step.saved_action;
                        const needsValue = ['fill', 'select', 'press'].includes(
                            step.action,
                        );
                        const valueHelp = hasSavedValue
                            ? 'The saved value is hidden. Leave this blank to keep it.'
                            : step.action === 'fill'
                              ? 'Leave blank to fill the field with an empty value.'
                              : step.action === 'press'
                                ? 'Enter a Playwright key name, such as Enter or Tab.'
                                : 'Enter the option value.';

                        return (
                            <fieldset
                                key={key}
                                className="flex min-w-0 items-start gap-2 rounded border bg-card p-3"
                            >
                                <legend className="px-1 text-sm font-medium">
                                    Step {index + 1}
                                </legend>
                                <div className="grid min-w-0 flex-1 gap-3">
                                    <div className="grid gap-1">
                                        <Label htmlFor={id('label')}>
                                            Step label (required)
                                        </Label>
                                        <Input
                                            id={id('label')}
                                            value={step.label}
                                            onChange={(e) =>
                                                updateStep(index, {
                                                    label: e.target.value,
                                                })
                                            }
                                            required
                                            aria-invalid={!!error('label')}
                                            aria-describedby={
                                                error('label')
                                                    ? id('label-error')
                                                    : undefined
                                            }
                                        />
                                        <InputError
                                            id={id('label-error')}
                                            message={error('label')}
                                        />
                                    </div>
                                    <div className="grid gap-1">
                                        <Label htmlFor={id('action')}>
                                            Action
                                        </Label>
                                        <Select
                                            value={step.action}
                                            onValueChange={(
                                                value: JourneyAction,
                                            ) => changeAction(index, value)}
                                        >
                                            <SelectTrigger
                                                id={id('action')}
                                                aria-invalid={!!error('action')}
                                                aria-describedby={
                                                    error('action')
                                                        ? id('action-error')
                                                        : undefined
                                                }
                                            >
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {(
                                                    Object.entries(
                                                        actionLabels,
                                                    ) as [
                                                        JourneyAction,
                                                        string,
                                                    ][]
                                                ).map(([action, label]) => (
                                                    <SelectItem
                                                        key={action}
                                                        value={action}
                                                        disabled={
                                                            action !==
                                                                'visit' &&
                                                            !canManageActions &&
                                                            action !==
                                                                step.action
                                                        }
                                                    >
                                                        {label}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <InputError
                                            id={id('action-error')}
                                            message={error('action')}
                                        />
                                    </div>
                                    {step.action === 'visit' ? (
                                        <div className="grid gap-1">
                                            <Label htmlFor={id('url')}>
                                                Step URL (required)
                                            </Label>
                                            <Input
                                                id={id('url')}
                                                value={step.url}
                                                onChange={(e) =>
                                                    updateStep(index, {
                                                        url: e.target.value,
                                                    })
                                                }
                                                type="url"
                                                placeholder="https://example.com/page"
                                                required
                                                aria-invalid={!!error('url')}
                                                aria-describedby={
                                                    error('url')
                                                        ? id('url-error')
                                                        : undefined
                                                }
                                            />
                                            <InputError
                                                id={id('url-error')}
                                                message={error('url')}
                                            />
                                        </div>
                                    ) : (
                                        <div className="grid gap-1">
                                            <Label htmlFor={id('selector')}>
                                                Element selector (required)
                                            </Label>
                                            <Input
                                                id={id('selector')}
                                                value={step.selector}
                                                onChange={(e) =>
                                                    updateStep(index, {
                                                        selector:
                                                            e.target.value,
                                                    })
                                                }
                                                placeholder={
                                                    step.action === 'submit'
                                                        ? 'form#checkout'
                                                        : '#element'
                                                }
                                                required
                                                aria-invalid={
                                                    !!error('selector')
                                                }
                                                aria-describedby={[
                                                    id('selector-help'),
                                                    error('selector') &&
                                                        id('selector-error'),
                                                ]
                                                    .filter(Boolean)
                                                    .join(' ')}
                                            />
                                            <p
                                                id={id('selector-help')}
                                                className="text-sm text-muted-foreground"
                                            >
                                                Use a Playwright selector.
                                                Submit actions must target a
                                                form.
                                            </p>
                                            <InputError
                                                id={id('selector-error')}
                                                message={error('selector')}
                                            />
                                        </div>
                                    )}
                                    {needsValue && (
                                        <div className="grid gap-1">
                                            <Label htmlFor={id('value')}>
                                                {step.action === 'press'
                                                    ? 'Key'
                                                    : step.action === 'select'
                                                      ? 'Option value'
                                                      : 'Value'}
                                            </Label>
                                            <Input
                                                id={id('value')}
                                                type={
                                                    step.is_sensitive
                                                        ? 'password'
                                                        : 'text'
                                                }
                                                autoComplete="off"
                                                value={step.value}
                                                disabled={
                                                    step.action === 'fill' &&
                                                    step.clear_value
                                                }
                                                onChange={(e) =>
                                                    updateStep(index, {
                                                        value: e.target.value,
                                                    })
                                                }
                                                aria-invalid={!!error('value')}
                                                aria-describedby={[
                                                    id('value-help'),
                                                    error('value') &&
                                                        id('value-error'),
                                                ]
                                                    .filter(Boolean)
                                                    .join(' ')}
                                            />
                                            <p
                                                id={id('value-help')}
                                                className="text-sm text-muted-foreground"
                                            >
                                                {valueHelp}
                                            </p>
                                            <InputError
                                                id={id('value-error')}
                                                message={error('value')}
                                            />
                                        </div>
                                    )}
                                    {step.action === 'fill' && (
                                        <div className="flex items-start gap-2">
                                            <input
                                                id={id('clear')}
                                                type="checkbox"
                                                checked={step.clear_value}
                                                onChange={(e) =>
                                                    updateStep(index, {
                                                        clear_value:
                                                            e.target.checked,
                                                        value: '',
                                                    })
                                                }
                                                className="mt-1 size-4 accent-primary"
                                                aria-invalid={
                                                    !!error('clear_value')
                                                }
                                                aria-describedby={
                                                    error('clear_value')
                                                        ? id('clear-error')
                                                        : undefined
                                                }
                                            />
                                            <Label htmlFor={id('clear')}>
                                                Fill with an empty value
                                            </Label>
                                            <InputError
                                                id={id('clear-error')}
                                                message={error('clear_value')}
                                            />
                                        </div>
                                    )}
                                    {step.action === 'check' && (
                                        <div className="grid gap-1">
                                            <Label htmlFor={id('value')}>
                                                Control state
                                            </Label>
                                            <Select
                                                value={step.value}
                                                onValueChange={(value) =>
                                                    updateStep(index, { value })
                                                }
                                            >
                                                <SelectTrigger
                                                    id={id('value')}
                                                    aria-invalid={
                                                        !!error('value')
                                                    }
                                                    aria-describedby={
                                                        [
                                                            hasSavedValue &&
                                                                id(
                                                                    'value-help',
                                                                ),
                                                            error('value') &&
                                                                id(
                                                                    'value-error',
                                                                ),
                                                        ]
                                                            .filter(Boolean)
                                                            .join(' ') ||
                                                        undefined
                                                    }
                                                >
                                                    <SelectValue placeholder="Keep saved state" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="true">
                                                        Checked
                                                    </SelectItem>
                                                    <SelectItem value="false">
                                                        Unchecked
                                                    </SelectItem>
                                                </SelectContent>
                                            </Select>
                                            {hasSavedValue && (
                                                <p
                                                    id={id('value-help')}
                                                    className="text-sm text-muted-foreground"
                                                >
                                                    The saved state is hidden;
                                                    leave unchanged to keep it.
                                                </p>
                                            )}
                                            <InputError
                                                id={id('value-error')}
                                                message={error('value')}
                                            />
                                        </div>
                                    )}
                                    {(needsValue ||
                                        step.action === 'check') && (
                                        <div className="flex items-start gap-2">
                                            <input
                                                id={id('sensitive')}
                                                type="checkbox"
                                                checked={step.is_sensitive}
                                                onChange={(e) =>
                                                    updateStep(index, {
                                                        is_sensitive:
                                                            e.target.checked,
                                                    })
                                                }
                                                className="mt-1 size-4 accent-primary"
                                            />
                                            <Label htmlFor={id('sensitive')}>
                                                Treat this value as sensitive
                                                during scans
                                            </Label>
                                        </div>
                                    )}
                                    {hasActions && (
                                        <>
                                            <div className="flex items-start gap-2">
                                                <input
                                                    id={id('audit')}
                                                    type="checkbox"
                                                    checked={step.audit_after}
                                                    onChange={(e) =>
                                                        updateStep(index, {
                                                            audit_after:
                                                                e.target
                                                                    .checked,
                                                        })
                                                    }
                                                    className="mt-1 size-4 accent-primary"
                                                />
                                                <Label htmlFor={id('audit')}>
                                                    Audit the page after this
                                                    step
                                                </Label>
                                            </div>
                                            <div className="grid gap-1">
                                                <Label htmlFor={id('timeout')}>
                                                    Timeout in milliseconds
                                                </Label>
                                                <Input
                                                    id={id('timeout')}
                                                    type="number"
                                                    min={1000}
                                                    max={60000}
                                                    value={step.timeout_ms}
                                                    onChange={(e) =>
                                                        updateStep(index, {
                                                            timeout_ms: Number(
                                                                e.target.value,
                                                            ),
                                                        })
                                                    }
                                                    required
                                                    aria-invalid={
                                                        !!error('timeout_ms')
                                                    }
                                                    aria-describedby={
                                                        error('timeout_ms')
                                                            ? id(
                                                                  'timeout-error',
                                                              )
                                                            : undefined
                                                    }
                                                />
                                                <InputError
                                                    id={id('timeout-error')}
                                                    message={error(
                                                        'timeout_ms',
                                                    )}
                                                />
                                            </div>
                                        </>
                                    )}
                                </div>
                                <div className="flex flex-col gap-1">
                                    <Button
                                        id={id('up')}
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        disabled={index === 0}
                                        onClick={() => moveStep(index, 'up')}
                                        aria-label={`Move step ${index + 1} up`}
                                    >
                                        <ArrowUp
                                            className="size-4"
                                            aria-hidden="true"
                                        />
                                    </Button>
                                    <Button
                                        id={id('down')}
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        disabled={
                                            index === data.steps.length - 1
                                        }
                                        onClick={() => moveStep(index, 'down')}
                                        aria-label={`Move step ${index + 1} down`}
                                    >
                                        <ArrowDown
                                            className="size-4"
                                            aria-hidden="true"
                                        />
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        disabled={data.steps.length === 1}
                                        onClick={() => removeStep(index)}
                                        aria-label={`Remove step ${index + 1}`}
                                        className="text-destructive hover:text-destructive"
                                    >
                                        <Trash2
                                            className="size-4"
                                            aria-hidden="true"
                                        />
                                    </Button>
                                </div>
                            </fieldset>
                        );
                    })}
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={addStep}
                        className="w-fit"
                        aria-invalid={!!errors.steps}
                        aria-describedby={
                            errors.steps ? `${prefix}-steps-error` : undefined
                        }
                    >
                        <Plus className="mr-1 size-4" aria-hidden="true" /> Add
                        step
                    </Button>
                    <div role="status" className="sr-only">
                        {announcement}
                    </div>
                </fieldset>
            )}
            {hasActions && !stepsReadOnly && (
                <div className="grid gap-2 rounded border p-4">
                    <p className="text-sm">
                        Actions can submit forms, change accounts, place orders,
                        or otherwise modify the live site. Use a safe test
                        account and review every step. Scheduled runs pause when
                        this journey changes.
                    </p>
                    <div className="flex items-start gap-2">
                        <input
                            id={`${prefix}-acknowledgement`}
                            type="checkbox"
                            checked={data.actions_acknowledged}
                            required
                            onChange={(e) =>
                                setData(
                                    'actions_acknowledged',
                                    e.target.checked,
                                )
                            }
                            className="mt-1 size-4 accent-primary"
                            aria-invalid={!!errors.actions_acknowledged}
                            aria-describedby={
                                errors.actions_acknowledged
                                    ? `${prefix}-acknowledgement-error`
                                    : undefined
                            }
                        />
                        <Label htmlFor={`${prefix}-acknowledgement`}>
                            I understand these actions can change the live site
                            (required).
                        </Label>
                    </div>
                    <InputError
                        id={`${prefix}-acknowledgement-error`}
                        message={errors.actions_acknowledged}
                    />
                </div>
            )}
            {permissionError && (
                <p role="alert" className="text-sm text-destructive">
                    {permissionError}
                </p>
            )}
            <div className="flex items-center gap-3 pt-2">
                <Button type="submit" disabled={processing}>
                    {submitLabel}
                </Button>
                <Button variant="ghost" asChild>
                    <Link href="/journeys">Cancel</Link>
                </Button>
            </div>
        </form>
    );
}
