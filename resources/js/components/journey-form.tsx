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

export default function JourneyForm({
    properties,
    initialData,
    method,
    url,
    submitLabel,
}: Props) {
    const { data, setData, post, patch, processing, errors } =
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
    const [errorAttempt, setErrorAttempt] = useState(0);
    const allErrors = errors as Record<string, string | undefined>;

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

    function stepId(key: number, field: 'label' | 'url') {
        return `${prefix}-step-${key}-${field}`;
    }

    function addStep() {
        const key = nextKey.current++;
        setKeys([...keys, key]);
        pendingFocus.current = stepId(key, 'label');
        setData('steps', [...data.steps, { label: '', url: '' }]);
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
        setData(
            'steps',
            data.steps.filter((_, i) => i !== index),
        );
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
        pendingFocus.current = stepId(nextKeys[swap], 'label');
        setData('steps', next);
        setAnnouncement(`Step ${index + 1} moved to position ${swap + 1}.`);
    }

    function updateStep(
        index: number,
        field: keyof JourneyStep,
        value: string,
    ) {
        const next = [...data.steps];
        next[index] = { ...next[index], [field]: value };
        setData('steps', next);
    }

    function submit(e: React.FormEvent) {
        e.preventDefault();
        const submittedKeys = [...keys];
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
                <Label htmlFor={`${prefix}-name`}>Journey name</Label>
                <Input
                    id={`${prefix}-name`}
                    value={data.name}
                    onChange={(e) => setData('name', e.target.value)}
                    placeholder="e.g. Marketing funnel"
                    autoFocus
                    aria-invalid={!!errors.name}
                    aria-describedby={
                        errors.name ? `${prefix}-name-error` : undefined
                    }
                />
                <InputError id={`${prefix}-name-error`} message={errors.name} />
            </div>
            <div className="grid gap-2">
                <Label htmlFor={`${prefix}-property`}>Property</Label>
                <Select
                    value={data.property_id}
                    onValueChange={(value) => setData('property_id', value)}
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
            <fieldset
                className="grid gap-3"
                aria-describedby={
                    errors.steps ? `${prefix}-steps-error` : undefined
                }
            >
                <legend className="text-sm font-medium">Steps</legend>
                <InputError
                    id={`${prefix}-steps-error`}
                    message={errors.steps}
                />
                {data.steps.map((step, index) => {
                    const key = keys[index];
                    const labelId = stepId(key, 'label');
                    const urlId = stepId(key, 'url');
                    const errorIndex = errorKeys.indexOf(key);
                    const labelError = allErrors[`steps.${errorIndex}.label`];
                    const urlError = allErrors[`steps.${errorIndex}.url`];
                    return (
                        <fieldset
                            key={key}
                            className="flex items-start gap-2 rounded border bg-card p-3"
                        >
                            <legend className="px-1 text-sm font-medium">
                                Step {index + 1}
                            </legend>
                            <div className="flex flex-1 flex-col gap-2">
                                <Label htmlFor={labelId}>Step label</Label>
                                <Input
                                    id={labelId}
                                    value={step.label}
                                    onChange={(e) =>
                                        updateStep(
                                            index,
                                            'label',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="Step label (e.g. Home page)"
                                    aria-invalid={!!labelError}
                                    aria-describedby={
                                        labelError
                                            ? `${labelId}-error`
                                            : undefined
                                    }
                                />
                                <InputError
                                    id={`${labelId}-error`}
                                    message={labelError}
                                />
                                <Label htmlFor={urlId}>Step URL</Label>
                                <Input
                                    id={urlId}
                                    value={step.url}
                                    onChange={(e) =>
                                        updateStep(index, 'url', e.target.value)
                                    }
                                    type="url"
                                    placeholder="https://example.com/page"
                                    aria-invalid={!!urlError}
                                    aria-describedby={
                                        urlError ? `${urlId}-error` : undefined
                                    }
                                />
                                <InputError
                                    id={`${urlId}-error`}
                                    message={urlError}
                                />
                            </div>
                            <div className="flex flex-col gap-1">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    disabled={index === 0}
                                    onClick={() => moveStep(index, 'up')}
                                    aria-label={`Move step ${index + 1} up`}
                                >
                                    <ArrowUp className="size-4" />
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    disabled={index === data.steps.length - 1}
                                    onClick={() => moveStep(index, 'down')}
                                    aria-label={`Move step ${index + 1} down`}
                                >
                                    <ArrowDown className="size-4" />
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
                                    <Trash2 className="size-4" />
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
                    <Plus className="mr-1 size-4" /> Add step
                </Button>
                <div role="status" aria-live="polite" className="sr-only">
                    {announcement}
                </div>
            </fieldset>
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
