import { useRef } from 'react';

export function useDialogFocusReturn() {
    const opener = useRef<HTMLElement | null>(null);

    function rememberOpener(element: HTMLElement) {
        opener.current = element;
    }

    function restoreFocus(event: Event) {
        if (
            opener.current?.isConnected &&
            !opener.current.matches(':disabled')
        ) {
            event.preventDefault();
            opener.current.focus();
            return;
        }

        const heading = document.querySelector<HTMLElement>('main h1');
        if (heading) {
            event.preventDefault();
            heading.tabIndex = -1;
            heading.focus();
        }
    }

    return { rememberOpener, restoreFocus };
}
