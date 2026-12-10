import { getFocusedElement, isolateKeyEvents } from './modal-focus';

type CloseReason = 'escape' | 'outside' | 'focusout' | 'programmatic';

interface PopoverOptions {
    getAnchor: () => HTMLElement | undefined;
    content: HTMLElement;
    getCompanion?: () => HTMLElement | null | undefined;
    focus?: () => void;
    onClose?: (reason: CloseReason) => void;
}

export function createAnchoredPopover(scope: HTMLElement) {
    const element = document.createElement('div');
    element.className = 'deck-popover';
    element.hidden = true;
    let active: PopoverOptions | undefined;

    function close(reason: CloseReason = 'programmatic'): void {
        if (!active) return;
        const previous = active;
        active = undefined;
        const anchor = previous.getAnchor();
        anchor?.setAttribute('aria-expanded', 'false');
        element.hidden = true;
        element.replaceChildren();
        window.removeEventListener('pointerdown', onPointerDown, true);
        window.removeEventListener('resize', onResize);
        if (reason === 'escape') anchor?.focus();
        previous.onClose?.(reason);
    }

    function onPointerDown(event: PointerEvent): void {
        const path = event.composedPath();
        const anchor = active?.getAnchor();
        const companion = active?.getCompanion?.();
        if (anchor && path.includes(anchor)) {
            // Keep focus in the popover until the anchor's click toggles it closed.
            event.preventDefault();
        } else if (!path.includes(element) && !(companion && path.includes(companion))) {
            close('outside');
        }
    }

    function onResize(): void {
        close('escape');
    }

    function reposition() {
        const anchor = active?.getAnchor();
        if (!anchor || !anchor.isConnected || !anchor.getClientRects().length) {
            close();
            return;
        }
        anchor.setAttribute('aria-expanded', 'true');
        const bounds = (active?.getCompanion?.() ?? anchor).getBoundingClientRect();
        element.style.setProperty('--popover-anchor-top', `${bounds.top}px`);
        element.style.setProperty('--popover-anchor-bottom', `${bounds.bottom}px`);
        return { anchor, bounds };
    }

    function open(options: PopoverOptions): void {
        close();
        active = options;
        element.removeAttribute('data-placement');
        element.replaceChildren(options.content);
        element.hidden = false;
        const position = reposition();
        if (position) {
            const { anchor, bounds } = position;
            const preferredHeight = element.getBoundingClientRect().height;
            element.style.setProperty('--popover-anchor-right', `${anchor.getBoundingClientRect().right}px`);
            element.style.setProperty('--popover-preferred-height', `${preferredHeight}px`);
            element.dataset.placement = 'below';
            if (element.getBoundingClientRect().height < preferredHeight
                && bounds.top > window.innerHeight - bounds.bottom) {
                element.dataset.placement = 'above';
            }
            window.addEventListener('pointerdown', onPointerDown, true);
            window.addEventListener('resize', onResize);
            if (options.focus) {
                options.focus();
            } else {
                element.querySelector<HTMLElement>('[tabindex="0"], button:not([tabindex="-1"])')
                    ?.focus({ preventScroll: true });
            }
        }
    }

    element.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            close('escape');
        }
    });
    function containsFocus(target: EventTarget | null): boolean {
        return target instanceof Node
            && (element.contains(target) || active?.getCompanion?.()?.contains(target) === true);
    }

    scope.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && containsFocus(event.target)) {
            event.preventDefault();
            event.stopPropagation();
            close('escape');
        }
    });
    scope.addEventListener('focusout', (event) => {
        if (active && containsFocus(event.target) && !containsFocus(event.relatedTarget)) {
            // A render can move or remove the focused node before restoring focus.
            const opened = active;
            queueMicrotask(() => {
                if (opened === active && !containsFocus(getFocusedElement(element))) close('focusout');
            });
        }
    });
    isolateKeyEvents(element);

    return { element, open, close, reposition };
}
