export interface DeckToast {
    readonly element: HTMLElement;
    show: (message: string, durationMs?: number) => void;
    hide: () => void;
}

export function createDeckToast(): DeckToast {
    const el = document.createElement('div');
    el.className = 'deck-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.hidden = true;

    let hideTimer: number | null = null;

    function clearTimer(): void {
        if (hideTimer !== null) {
            window.clearTimeout(hideTimer);
            hideTimer = null;
        }
    }

    function hide(): void {
        clearTimer();
        el.classList.remove('is-visible');
        el.hidden = true;
    }

    function show(message: string, durationMs = 2400): void {
        clearTimer();
        el.textContent = message;
        el.hidden = false;
        // Force layout frame so CSS transition replays cleanly
        void el.offsetWidth;
        el.classList.add('is-visible');

        hideTimer = window.setTimeout(() => {
            hide();
        }, durationMs);
    }

    return {
        element: el,
        show,
        hide
    };
}
