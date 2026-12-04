export type JourneyProperty = {
    id: number;
    name: string;
};

export type JourneyStep = {
    id?: number;
    label: string;
    url: string;
};

export type JourneyFormData = {
    name: string;
    property_id: string;
    description: string;
    steps: JourneyStep[];
};

export type Journey = {
    id: number;
    name: string;
    description: string | null;
    property_id: number | null;
    steps: (JourneyStep & { id: number; position: number })[];
};
