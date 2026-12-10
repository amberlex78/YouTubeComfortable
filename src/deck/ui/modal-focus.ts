export function getFocusedElement(element: HTMLElement): Element | null {
    const root = element.getRootNode();
    return root instanceof ShadowRoot ? root.activeElement : document.activeElement;
}

export function holdModalFocus(backdrop: HTMLElement): () => void {
    const focused = getFocusedElement(backdrop);
    const siblings = new Map<HTMLElement, boolean>();
    for (const child of Array.from(backdrop.parentElement?.children ?? [])) {
        if (!(child instanceof HTMLElement) || child === backdrop || child.classList.contains('deck-toast')) {
            continue;
        }
        siblings.set(child, child.inert);
        child.inert = true;
    }

    const trapTab = (event: KeyboardEvent): void => {
        if (event.key !== 'Tab') return;
        const stops = Array.from(backdrop.querySelectorAll<HTMLElement>('button, input, a[href], [tabindex]'))
            .filter((item) => item.tabIndex >= 0 && !item.matches(':disabled') && item.getClientRects().length > 0);
        const focusedIndex = stops.findIndex((item) => item === getFocusedElement(backdrop));
        if (!stops.length || focusedIndex === -1 || focusedIndex === (event.shiftKey ? 0 : stops.length - 1)) {
            event.preventDefault();
            (event.shiftKey ? stops.at(-1) : stops[0])?.focus();
        }
    };
    backdrop.addEventListener('keydown', trapTab);
    return () => {
        backdrop.removeEventListener('keydown', trapTab);
        for (const [element, wasInert] of siblings) element.inert = wasInert;
        if (focused instanceof HTMLElement && focused.isConnected && !focused.matches(':disabled')) {
            focused.focus({ preventScroll: true });
        }
    };
}

export function isolateKeyEvents(element: HTMLElement): void {
    for (const type of ['keydown', 'keyup', 'keypress']) {
        element.addEventListener(type, (event) => event.stopPropagation());
    }
}
