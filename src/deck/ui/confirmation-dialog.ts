import { holdModalFocus, isolateKeyEvents } from './modal-focus';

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
    cancelBtn.className = 'deck-control confirm-btn-cancel';

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'deck-control confirm-btn-primary';

    actionsEl.append(cancelBtn, confirmBtn);
    card.append(titleEl, messageEl, actionsEl);
    backdrop.appendChild(card);

    let dialogOpen = false;
    let activeResolver: ((confirmed: boolean) => void) | null = null;
    let releaseFocus: (() => void) | undefined;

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
        releaseFocus?.();
        releaseFocus = undefined;

        const resolve = activeResolver;
        activeResolver = null;
        resolve?.(confirmed);
    }

    function confirm(request: ConfirmationDialogRequest): Promise<boolean> {
        if (dialogOpen) {
            finish(false);
        }

        titleEl.textContent = request.title;
        messageEl.textContent = request.message;
        cancelBtn.textContent = request.cancelLabel;
        confirmBtn.textContent = request.confirmLabel;
        confirmBtn.classList.toggle('is-danger', request.tone === 'danger');

        dialogOpen = true;
        backdrop.hidden = false;
        releaseFocus = holdModalFocus(backdrop);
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

    isolateKeyEvents(backdrop);

    return {
        element: backdrop,
        isOpen: () => dialogOpen,
        confirm,
        close
    };
}
