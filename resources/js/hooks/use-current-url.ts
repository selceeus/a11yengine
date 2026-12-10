import type { InertiaLinkProps } from '@inertiajs/react';
import { usePage } from '@inertiajs/react';
import { toUrl } from '@/lib/utils';

export type IsCurrentUrlFn = (
    urlToCheck: NonNullable<InertiaLinkProps['href']>,
    currentUrl?: string,
) => boolean;

export type WhenCurrentUrlFn = <TIfTrue, TIfFalse = null>(
    urlToCheck: NonNullable<InertiaLinkProps['href']>,
    ifTrue: TIfTrue,
    ifFalse?: TIfFalse,
) => TIfTrue | TIfFalse;

export type NavMatch = 'exact' | 'section' | null;

export type GetNavMatchFn = (
    urlToCheck: NonNullable<InertiaLinkProps['href']>,
    candidateUrls?: NonNullable<InertiaLinkProps['href']>[],
) => NavMatch;

export type UseCurrentUrlReturn = {
    currentUrl: string;
    isCurrentUrl: IsCurrentUrlFn;
    whenCurrentUrl: WhenCurrentUrlFn;
    getNavMatch: GetNavMatchFn;
};

function toPathname(url: NonNullable<InertiaLinkProps['href']>): string | null {
    try {
        const pathname = new URL(toUrl(url), window.location.origin).pathname;

        return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
    } catch {
        return null;
    }
}

function containsPath(sectionPath: string, path: string): boolean {
    return (
        path === sectionPath ||
        (sectionPath !== '/' && path.startsWith(`${sectionPath}/`))
    );
}

export function useCurrentUrl(): UseCurrentUrlReturn {
    const page = usePage();
    const currentUrlPath = new URL(page.url, window?.location.origin).pathname;

    const isCurrentUrl: IsCurrentUrlFn = (
        urlToCheck: NonNullable<InertiaLinkProps['href']>,
        currentUrl?: string,
    ) => {
        const urlToCompare = currentUrl ?? currentUrlPath;
        const urlString = toUrl(urlToCheck);

        if (!urlString.startsWith('http')) {
            return urlString === urlToCompare;
        }

        try {
            const absoluteUrl = new URL(urlString);
            return absoluteUrl.pathname === urlToCompare;
        } catch {
            return false;
        }
    };

    const whenCurrentUrl: WhenCurrentUrlFn = <TIfTrue, TIfFalse = null>(
        urlToCheck: NonNullable<InertiaLinkProps['href']>,
        ifTrue: TIfTrue,
        ifFalse: TIfFalse = null as TIfFalse,
    ): TIfTrue | TIfFalse => {
        return isCurrentUrl(urlToCheck) ? ifTrue : ifFalse;
    };

    /**
     * Matches the URL to the current path or one of its descendants. When
     * candidates are given, only the most specific matching candidate wins.
     */
    const getNavMatch: GetNavMatchFn = (urlToCheck, candidateUrls = []) => {
        const currentPath = toPathname(currentUrlPath);
        const path = toPathname(urlToCheck);

        if (!currentPath || !path || !containsPath(path, currentPath)) {
            return null;
        }

        const hasMoreSpecificMatch = candidateUrls.some((candidateUrl) => {
            const candidatePath = toPathname(candidateUrl);

            return (
                candidatePath !== null &&
                candidatePath.length > path.length &&
                containsPath(candidatePath, currentPath)
            );
        });

        if (hasMoreSpecificMatch) {
            return null;
        }

        return path === currentPath ? 'exact' : 'section';
    };

    return {
        currentUrl: currentUrlPath,
        isCurrentUrl,
        whenCurrentUrl,
        getNavMatch,
    };
}
