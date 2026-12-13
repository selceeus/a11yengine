import { useEffect, useState } from 'react';

export type ChartThemeColors = {
    text: string;
    grid: string;
};

function readColors(): ChartThemeColors {
    if (typeof document === 'undefined') {
        return { text: '#525252', grid: 'rgba(0,0,0,0.08)' };
    }

    const root = document.documentElement;
    const text = getComputedStyle(root)
        .getPropertyValue('--muted-foreground')
        .trim();
    const isDark = root.classList.contains('dark');

    return {
        text: text || (isDark ? '#a3a3a3' : '#525252'),
        grid: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
    };
}

/**
 * Canvas cannot resolve CSS custom properties, so resolve the theme tokens
 * to concrete colours and refresh them when the light/dark class changes.
 */
export function useChartThemeColors(): ChartThemeColors {
    const [colors, setColors] = useState<ChartThemeColors>(readColors);

    useEffect(() => {
        const observer = new MutationObserver(() => setColors(readColors()));
        observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['class'],
        });

        return () => observer.disconnect();
    }, []);

    return colors;
}
