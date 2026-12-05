import { useId } from 'react';
import InputError from '@/components/input-error';
import { Label } from '@/components/ui/label';
import { journeyActionLabels, type JourneySummary } from '@/types/journey';

type Props = {
    journey: JourneySummary;
    acknowledged: boolean;
    onAcknowledgedChange: (acknowledged: boolean) => void;
    recurring?: boolean;
    error?: string;
};

export default function JourneyReview({
    journey,
    acknowledged,
    onAcknowledgedChange,
    recurring = false,
    error,
}: Props) {
    const id = useId();

    return (
        <section
            className="grid gap-3 rounded border p-4"
            aria-labelledby={`${id}-heading`}
        >
            <h3 id={`${id}-heading`} className="text-sm font-semibold">
                Review {journey.name}
            </h3>
            <ol className="list-inside list-decimal text-sm">
                {journey.steps.map((step, index) => (
                    <li key={index}>
                        {step.label} — {journeyActionLabels[step.action]}
                    </li>
                ))}
            </ol>
            {journey.has_actions && (
                <>
                    <p id={`${id}-warning`} className="text-sm">
                        These actions can submit forms, place orders, or
                        otherwise change the live site
                        {recurring ? ' on every scheduled run' : ''}. Use a safe
                        test account. Values are hidden; ask a property
                        administrator for details before approving.
                    </p>
                    {!journey.actions_approved && (
                        <p className="text-sm">
                            A property administrator must review and save these
                            actions before this journey can run.
                        </p>
                    )}
                    <div className="flex items-start gap-2">
                        <input
                            id={`${id}-acknowledgement`}
                            type="checkbox"
                            checked={acknowledged}
                            onChange={(event) =>
                                onAcknowledgedChange(event.target.checked)
                            }
                            disabled={!journey.actions_approved}
                            required
                            className="mt-1 size-4 accent-primary"
                            aria-invalid={!!error}
                            aria-describedby={[
                                `${id}-warning`,
                                error && `${id}-error`,
                            ]
                                .filter(Boolean)
                                .join(' ')}
                        />
                        <Label htmlFor={`${id}-acknowledgement`}>
                            I reviewed these actions and understand they can
                            change the live site (required).
                        </Label>
                    </div>
                    <InputError id={`${id}-error`} message={error} />
                </>
            )}
        </section>
    );
}
