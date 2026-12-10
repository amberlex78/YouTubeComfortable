import { getFocusedElement, isolateKeyEvents } from './modal-focus';

type CloseReason = 'escape' | 'outside' | 'focusout' | 'programmatic';

interface PopoverOptions {
    getAnchor: () => HTMLElement | undefined;
    content: HTMLElement;
    getCompanion?: () => HTMLElement | null | undefined;
    lockPlacement?: boolean;
    focus?: () => void;
    onClose?: (reason: CloseReason) => void;
}

export function createAnchoredPopover(scope: HTMLElement) {
    const element = document.createElement('div');
    element.className = 'deck-popover';
    element.hidden = true;
    let active: PopoverOptions | undefined;
    let lockedPlacement: { up: boolean; height: number } | undefined;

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

    function reposition(): boolean {
        const anchor = active?.getAnchor();
        if (!anchor || !anchor.isConnected || !anchor.getClientRects().length) {
            close();
            return false;
        }
        anchor.setAttribute('aria-expanded', 'true');
        const rect = anchor.getBoundingClientRect();
        const verticalBounds = active?.getCompanion?.()?.getBoundingClientRect() ?? rect;
        const margin = 8;
        const gap = 4;
        const below = Math.max(0, window.innerHeight - verticalBounds.bottom - margin - gap);
        const above = Math.max(0, verticalBounds.top - margin - gap);
        if (lockedPlacement) {
            const height = Math.min(lockedPlacement.height, above);
            element.style.maxHeight = lockedPlacement.up ? `${height}px` : `min(22rem, ${below}px)`;
            const top = lockedPlacement.up ? verticalBounds.top - gap - height : verticalBounds.bottom + gap;
            element.style.top = `${Math.max(margin, top)}px`;
            return true;
        }
        element.style.maxHeight = 'min(22rem, calc(100vh - 16px))';
        const up = below < element.offsetHeight && above > below;
        element.style.maxHeight = `min(22rem, ${up ? above : below}px)`;
        const bounds = element.getBoundingClientRect();
        element.style.top = `${Math.max(margin, up ? verticalBounds.top - gap - bounds.height : verticalBounds.bottom + gap)}px`;
        const left = Math.min(rect.right - bounds.width, window.innerWidth - bounds.width - margin);
        element.style.left = `${Math.max(margin, left)}px`;
        if (active?.lockPlacement) {
            lockedPlacement = { up, height: bounds.height };
            element.style.width = `${bounds.width}px`;
            // A menu opened above the row can scroll within its original space as options return.
            if (up) element.style.maxHeight = `${bounds.height}px`;
        }
        return true;
    }

    function open(options: PopoverOptions): void {
        close();
        active = options;
        lockedPlacement = undefined;
        element.style.left = '0px';
        element.style.width = '';
        element.classList.toggle('deck-popover-locked', options.lockPlacement === true);
        element.replaceChildren(options.content);
        element.hidden = false;
        if (reposition()) {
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
