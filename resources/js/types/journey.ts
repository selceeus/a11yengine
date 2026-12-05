export type JourneyProperty = {
    id: number;
    name: string;
    can_manage_actions: boolean;
};

export type JourneyAction =
    | 'visit'
    | 'click'
    | 'fill'
    | 'select'
    | 'check'
    | 'press'
    | 'submit'
    | 'wait_for';

export const journeyActionLabels: Record<JourneyAction, string> = {
    visit: 'Visit a URL',
    click: 'Click an element',
    fill: 'Fill a field',
    select: 'Select an option',
    check: 'Check or uncheck',
    press: 'Press a key',
    submit: 'Submit a form',
    wait_for: 'Wait for an element',
};

export type JourneySummary = {
    id: number;
    name: string;
    steps_count: number;
    has_actions: boolean;
    actions_approved: boolean;
    fingerprint: string;
    steps: { label: string; action: JourneyAction }[];
};

export type JourneyStep = {
    id?: number;
    label: string;
    url: string;
    action: JourneyAction;
    selector: string;
    value: string;
    clear_value: boolean;
    is_sensitive: boolean;
    audit_after: boolean;
    timeout_ms: number;
    has_saved_value: boolean;
    saved_action?: JourneyAction;
};

export type JourneyFormData = {
    name: string;
    property_id: string;
    description: string;
    steps: JourneyStep[];
    actions_acknowledged: boolean;
};

export type Journey = {
    id: number;
    name: string;
    description: string | null;
    property_id: number | null;
    steps: {
        id: number;
        position: number;
        label: string;
        url: string | null;
        action: JourneyAction;
        selector: string | null;
        is_sensitive: boolean;
        audit_after: boolean;
        timeout_ms: number;
        has_value: boolean;
    }[];
};
