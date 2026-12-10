export interface ConfirmationDialogRequest {
    title: string;
    message: string;
    confirmLabel: string;
    cancelLabel: string;
    tone?: 'default' | 'danger';
}

export interface ConfirmationDialog {
    readonly element: HTMLElement;
    isOpen: () => boolean;
    confirm: (request: ConfirmationDialogRequest) => Promise<boolean>;
    close: () => void;
}

interface SavedSiblingInert {
    element: HTMLElement;
    wasInert: boolean;
}

export function createConfirmationDialog(): ConfirmationDialog {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop confirm-backdrop';
    backdrop.hidden = true;

    const card = document.createElement('div');
    card.className = 'confirm-dialog-card';
    card.setAttribute('role', 'alertdialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'confirm-dialog-title');
    card.setAttribute('aria-describedby', 'confirm-dialog-message');

    const titleEl = document.createElement('h2');
    titleEl.className = 'confirm-dialog-title';
    titleEl.id = 'confirm-dialog-title';

    const messageEl = document.createElement('p');
    messageEl.className = 'confirm-dialog-message';
    messageEl.id = 'confirm-dialog-message';

    const actionsEl = document.createElement('div');
    actionsEl.className = 'confirm-dialog-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'confirm-btn confirm-btn-cancel';

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'confirm-btn confirm-btn-primary';

    actionsEl.append(cancelBtn, confirmBtn);
    card.append(titleEl, messageEl, actionsEl);
    backdrop.appendChild(card);

    let dialogOpen = false;
    let activeResolver: ((confirmed: boolean) => void) | null = null;
    let previousFocusedElement: HTMLElement | null = null;
    let savedSiblings: SavedSiblingInert[] = [];

    function captureFocusedElement(): HTMLElement | null {
        const root = backdrop.getRootNode();
        const active =
            root instanceof ShadowRoot ? root.activeElement : document.activeElement;
        return active instanceof HTMLElement ? active : null;
    }

    function applySiblingsInert(): void {
        savedSiblings = [];
        const parent = backdrop.parentElement;
        if (!parent) {
            return;
        }

        for (const child of Array.from(parent.children)) {
            if (
                !(child instanceof HTMLElement) ||
                child === backdrop ||
                child.classList.contains('deck-toast')
            ) {
                continue;
            }
            savedSiblings.push({
                element: child,
                wasInert: child.inert
            });
            child.inert = true;
        }
    }

    function restoreSiblingsInert(): void {
        for (const item of savedSiblings) {
            item.element.inert = item.wasInert;
        }
        savedSiblings = [];
    }

    function restorePreviousFocus(): void {
        const target = previousFocusedElement;
        previousFocusedElement = null;
        if (!target || !target.isConnected) {
            return;
        }
        if ('disabled' in target && Boolean((target as HTMLButtonElement).disabled)) {
            return;
        }
        try {
            target.focus({ preventScroll: true });
        } catch {
            target.focus();
        }
    }

    const handleWindowKeydown = (event: KeyboardEvent): void => {
        if (!dialogOpen) {
            return;
        }
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            finish(false);
        }
    };

    function finish(confirmed: boolean): void {
        if (!dialogOpen) {
            return;
        }
        dialogOpen = false;
        backdrop.hidden = true;
        window.removeEventListener('keydown', handleWindowKeydown, true);
        restoreSiblingsInert();

        const resolve = activeResolver;
        activeResolver = null;
        restorePreviousFocus();
        resolve?.(confirmed);
    }

    function confirm(request: ConfirmationDialogRequest): Promise<boolean> {
        if (dialogOpen) {
            finish(false);
        }

        previousFocusedElement = captureFocusedElement();
        titleEl.textContent = request.title;
        messageEl.textContent = request.message;
        cancelBtn.textContent = request.cancelLabel;
        confirmBtn.textContent = request.confirmLabel;
        confirmBtn.classList.toggle('is-danger', request.tone === 'danger');

        dialogOpen = true;
        backdrop.hidden = false;
        applySiblingsInert();
        window.addEventListener('keydown', handleWindowKeydown, true);

        cancelBtn.focus();
        requestAnimationFrame(() => {
            if (dialogOpen) {
                cancelBtn.focus();
            }
        });

        return new Promise<boolean>((resolve) => {
            activeResolver = resolve;
        });
    }

    function close(): void {
        finish(false);
    }

    cancelBtn.addEventListener('click', () => {
        finish(false);
    });

    confirmBtn.addEventListener('click', () => {
        finish(true);
    });

    backdrop.addEventListener('click', (event: MouseEvent) => {
        if (event.target === backdrop) {
            finish(false);
        }
    });

    backdrop.addEventListener('keydown', (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            finish(false);
            return;
        }

        if (event.key === 'Tab') {
            const focusables = [cancelBtn, confirmBtn];
            const root = backdrop.getRootNode();
            const current =
                root instanceof ShadowRoot ? root.activeElement : document.activeElement;
            const currentIdx = focusables.indexOf(current as HTMLButtonElement);

            event.preventDefault();
            if (event.shiftKey) {
                const prevIdx = currentIdx <= 0 ? focusables.length - 1 : currentIdx - 1;
                focusables[prevIdx].focus();
            } else {
                const nextIdx =
                    currentIdx === -1 || currentIdx >= focusables.length - 1
                        ? 0
                        : currentIdx + 1;
                focusables[nextIdx].focus();
            }
        }

        event.stopPropagation();
    });

    backdrop.addEventListener('keyup', (event: KeyboardEvent) => {
        event.stopPropagation();
    });

    backdrop.addEventListener('keypress', (event: KeyboardEvent) => {
        event.stopPropagation();
    });

    return {
        element: backdrop,
        isOpen: () => dialogOpen,
        confirm,
        close
    };
}
