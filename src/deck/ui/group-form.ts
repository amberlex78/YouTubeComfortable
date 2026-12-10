import { formatMessage, getDeckMessages, type SupportedLocale } from '../../shared/i18n';
import { MAX_GROUP_NAME_LENGTH } from '../../shared/storage-schema';
import type { ChannelGroupNameError, DeckChannelGroup } from '../../shared/types';
import { validateChannelGroupName } from '../deck-store';
import { isolateKeyEvents } from './modal-focus';

export type SaveGroupOutcome =
    | { ok: true; groupId: string }
    | { ok: false; reason: ChannelGroupNameError | 'saveFailed' };

interface GroupFormOptions {
    id: string;
    locale: SupportedLocale;
    getGroups: () => readonly DeckChannelGroup[];
    onSave: (name: string, editingGroupId?: string) => Promise<SaveGroupOutcome>;
    onSaved: (groupId: string, editingGroupId?: string) => void;
    onCancel: () => void;
    onLayoutChange?: () => void;
}

export function createGroupForm(options: GroupFormOptions) {
    const msg = getDeckMessages(options.locale);
    const element = document.createElement('form');
    element.id = options.id;
    element.className = 'group-form';
    element.hidden = true;
    element.noValidate = true;
    element.innerHTML = `
        <label for="${options.id}-name">${msg.groupNameLabel}</label>
        <div class="group-form-controls">
            <input class="search-input" id="${options.id}-name" type="text" maxlength="${MAX_GROUP_NAME_LENGTH}" autocomplete="off" aria-describedby="${options.id}-error">
            <button class="deck-control btn-add" type="submit">${msg.groupCreateSubmit}</button>
            <button class="deck-control confirm-btn-cancel" type="button">${msg.cancel}</button>
        </div>
        <div class="group-form-error" id="${options.id}-error" role="alert"></div>
    `;
    const input = element.querySelector('input')!;
    const submit = element.querySelector<HTMLButtonElement>('[type="submit"]')!;
    const error = element.querySelector<HTMLElement>('[role="alert"]')!;
    let editingGroupId: string | undefined;
    let session = 0;
    let saving = false;

    function showError(reason?: ChannelGroupNameError | 'saveFailed', name = input.value): void {
        const errors = {
            empty: msg.groupNameErrorEmpty,
            duplicate: formatMessage(msg.groupNameErrorDuplicate, { name: name.trim() }),
            tooLong: formatMessage(msg.groupNameErrorTooLong, { max: MAX_GROUP_NAME_LENGTH }),
            saveFailed: msg.groupSaveError
        };
        error.textContent = reason ? errors[reason] : '';
        input.setAttribute('aria-invalid', String(Boolean(reason && reason !== 'saveFailed')));
        options.onLayoutChange?.();
    }

    function open(group?: DeckChannelGroup): void {
        if (element.hidden || editingGroupId !== group?.id) {
            session++;
            editingGroupId = group?.id;
            input.value = group?.name ?? '';
            submit.textContent = group ? msg.groupRenameSubmit : msg.groupCreateSubmit;
            showError();
        }
        element.hidden = false;
        options.onLayoutChange?.();
        input.focus({ preventScroll: true });
    }

    function close(): void {
        session++;
        element.hidden = true;
        editingGroupId = undefined;
        input.value = '';
        showError();
    }

    async function save(): Promise<void> {
        if (saving) return;
        const name = input.value;
        const groupId = editingGroupId;
        const validation = validateChannelGroupName(options.getGroups(), name, groupId);
        if (!validation.ok) {
            showError(validation.reason);
            input.focus();
            return;
        }
        const currentSession = session;
        saving = true;
        submit.setAttribute('aria-disabled', 'true');
        let result: SaveGroupOutcome;
        try {
            result = await options.onSave(name, groupId);
        } catch {
            result = { ok: false, reason: 'saveFailed' };
        }
        saving = false;
        submit.removeAttribute('aria-disabled');
        if (currentSession !== session) return;
        if (!result.ok) {
            showError(result.reason, name);
            input.focus();
            return;
        }
        options.onSaved(result.groupId, groupId);
    }

    element.addEventListener('submit', (event) => { event.preventDefault(); void save(); });
    input.addEventListener('input', () => {
        const result = validateChannelGroupName(options.getGroups(), input.value, editingGroupId);
        showError(result.ok || result.reason === 'empty' ? undefined : result.reason);
    });
    element.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            options.onCancel();
        }
    });
    isolateKeyEvents(element);
    element.querySelector('[type="button"]')!.addEventListener('click', options.onCancel);

    return { element, input, open, close };
}
