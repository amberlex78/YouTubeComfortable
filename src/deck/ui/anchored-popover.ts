import { isolateKeyEvents } from './modal-focus';

type CloseReason = 'escape' | 'outside' | 'focusout' | 'programmatic';

interface PopoverOptions {
    getAnchor: () => HTMLElement | undefined;
    content: HTMLElement;
    onClose?: (reason: CloseReason) => void;
}

export function createAnchoredPopover() {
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
        if (anchor && path.includes(anchor)) {
            // Keep focus in the popover until the anchor's click toggles it closed.
            event.preventDefault();
        } else if (!path.includes(element)) {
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
        const margin = 8;
        const gap = 4;
        const below = Math.max(0, window.innerHeight - rect.bottom - margin - gap);
        const above = Math.max(0, rect.top - margin - gap);
        element.style.maxHeight = 'min(22rem, calc(100vh - 16px))';
        const up = below < element.offsetHeight && above > below;
        element.style.maxHeight = `min(22rem, ${up ? above : below}px)`;
        element.style.top = `${Math.max(margin, up ? rect.top - gap - element.offsetHeight : rect.bottom + gap)}px`;
        const left = Math.min(rect.right - element.offsetWidth, window.innerWidth - element.offsetWidth - margin);
        element.style.left = `${Math.max(margin, left)}px`;
        return true;
    }

    function open(options: PopoverOptions): void {
        close();
        active = options;
        element.replaceChildren(options.content);
        element.hidden = false;
        if (reposition()) {
            window.addEventListener('pointerdown', onPointerDown, true);
            window.addEventListener('resize', onResize);
            const first = element.querySelector<HTMLElement>('[tabindex="0"], input:not(:disabled), button:not([tabindex="-1"])');
            first?.focus({ preventScroll: true });
        }
    }

    element.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            close('escape');
        }
    });
    element.addEventListener('focusout', (event) => {
        const target = event.relatedTarget;
        if (!(target instanceof Node) || !element.contains(target)) {
            // A render can move or remove the focused node before restoring focus.
            const opened = active;
            queueMicrotask(() => {
                if (opened === active && !element.matches(':focus-within')) close('focusout');
            });
        }
    });
    isolateKeyEvents(element);

    return { element, open, close, reposition };
}
