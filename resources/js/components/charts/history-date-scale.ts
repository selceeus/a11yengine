export function historyDateScale(dates: number[]) {
    const first = dates[0];
    const last = dates[dates.length - 1];
    const padding = first === last ? 12 * 60 * 60 * 1000 : 0;

    return {
        type: 'linear' as const,
        min: first - padding,
        max: last + padding,
        ticks: {
            callback: (value: string | number) =>
                new Date(Number(value)).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                }),
        },
    };
}
