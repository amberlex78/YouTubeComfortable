export type ToastTone = 'default' | 'error';

export interface DeckToast {
    readonly element: HTMLElement;
    show: (message: string, durationMs?: number, tone?: ToastTone) => void;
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
        el.classList.remove('is-visible', 'is-error');
        el.hidden = true;
    }

    function show(message: string, durationMs = 2400, tone: ToastTone = 'default'): void {
        clearTimer();
        el.textContent = message;
        el.classList.toggle('is-error', tone === 'error');
        el.setAttribute('role', tone === 'error' ? 'alert' : 'status');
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
