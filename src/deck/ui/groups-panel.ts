import { formatGroupChannelCount, formatMessage, getDeckMessages, type SupportedLocale } from '../../shared/i18n';
import { MAX_GROUP_NAME_LENGTH } from '../../shared/storage-schema';
import type { ChannelGroupNameError, DeckChannelGroup } from '../../shared/types';
import { sortChannelGroups, validateChannelGroupName } from '../deck-store';
import { iconMarkup } from './icons';

export type CreateGroupOutcome =
    | { ok: true; groupId: string }
    | { ok: false; reason: ChannelGroupNameError | 'saveFailed' };

interface GroupsPanelOptions {
    locale: SupportedLocale;
    onCreateGroup: (name: string) => Promise<CreateGroupOutcome>;
    onOpenGroup: (groupId: string) => void;
    onDeleteGroup: (groupId: string) => void;
}

interface GroupRow {
    element: HTMLLIElement;
    open: HTMLButtonElement;
    name: HTMLElement;
    count: HTMLElement;
    remove: HTMLButtonElement;
}

export function createGroupsPanel(options: GroupsPanelOptions) {
    const { locale } = options;
    const msg = getDeckMessages(locale);
    const element = document.createElement('section');
    element.className = 'deck-panel';
    element.id = 'panel-groups';
    element.setAttribute('role', 'tabpanel');
    element.setAttribute('aria-labelledby', 'tab-groups');
    element.hidden = true;
    element.innerHTML = `
        <div class="deck-page-container">
            <div class="deck-page-toolbar">
                <button class="btn-add" type="button" id="groups-add" aria-expanded="false" aria-controls="groups-form">${msg.groupsAddButton}</button>
                <span class="deck-count-badge" id="groups-count"></span>
            </div>
            <div class="deck-card">
                <form class="group-create-form" id="groups-form" hidden novalidate>
                    <label for="groups-name">${msg.groupNameLabel}</label>
                    <div class="group-form-controls">
                        <input class="search-input" id="groups-name" type="text" maxlength="${MAX_GROUP_NAME_LENGTH}" autocomplete="off" aria-describedby="groups-error">
                        <button class="btn-add" type="submit">${msg.groupCreateSubmit}</button>
                        <button class="confirm-btn confirm-btn-cancel" type="button" id="groups-cancel">${msg.cancel}</button>
                    </div>
                    <div class="group-form-error" id="groups-error" role="alert"></div>
                </form>
                <div class="state-box deck-card-state groups-empty" id="groups-empty">
                    ${iconMarkup('folder')}
                    <strong>${msg.groupsEmptyTitle}</strong>
                    <div>${msg.groupsEmptyHint}</div>
                    <button class="btn-add" type="button">${msg.groupsCreateFirst}</button>
                </div>
                <ul class="groups-list" id="groups-list"></ul>
            </div>
        </div>
    `;

    const add = element.querySelector<HTMLButtonElement>('#groups-add')!;
    const count = element.querySelector<HTMLElement>('#groups-count')!;
    const empty = element.querySelector<HTMLElement>('#groups-empty')!;
    const list = element.querySelector<HTMLUListElement>('#groups-list')!;
    const form = element.querySelector<HTMLFormElement>('#groups-form')!;
    const input = element.querySelector<HTMLInputElement>('#groups-name')!;
    const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
    const error = element.querySelector<HTMLElement>('#groups-error')!;
    const rows = new Map<string, GroupRow>();
    let groups: readonly DeckChannelGroup[] = [];
    let saving = false;
    let formSession = 0;

    function showError(reason?: ChannelGroupNameError | 'saveFailed', name = input.value): void {
        const errors = {
            empty: msg.groupNameErrorEmpty,
            duplicate: formatMessage(msg.groupNameErrorDuplicate, { name: name.trim() }),
            tooLong: formatMessage(msg.groupNameErrorTooLong, { max: MAX_GROUP_NAME_LENGTH }),
            saveFailed: msg.groupSaveError
        };
        error.textContent = reason ? errors[reason] : '';
        input.setAttribute('aria-invalid', String(Boolean(reason && reason !== 'saveFailed')));
    }

    function openCreateForm(): void {
        form.hidden = false;
        add.setAttribute('aria-expanded', 'true');
        input.focus();
    }

    function closeCreateForm(restoreFocus = false): void {
        if (form.hidden) return;
        formSession++;
        form.hidden = true;
        add.setAttribute('aria-expanded', 'false');
        input.value = '';
        showError();
        if (restoreFocus) add.focus();
    }

    function focusGroup(groupId?: string): void {
        (groupId ? rows.get(groupId)?.open ?? add : add).focus();
    }

    function createRow(id: string): GroupRow {
        const row = document.createElement('li');
        row.className = 'group-row';
        row.innerHTML = `
            <button class="group-row-main" type="button" aria-haspopup="dialog">
                ${iconMarkup('folder')}<span class="group-row-name"></span><span class="deck-count-badge group-count-badge"></span>
            </button>
            <button type="button" class="icon-btn group-delete-btn">✕</button>
        `;
        const open = row.querySelector<HTMLButtonElement>('.group-row-main')!;
        const remove = row.querySelector<HTMLButtonElement>('.group-delete-btn')!;
        open.addEventListener('click', () => options.onOpenGroup(id));
        remove.addEventListener('click', () => options.onDeleteGroup(id));
        return {
            element: row, open, remove,
            name: row.querySelector('.group-row-name')!,
            count: row.querySelector('.group-count-badge')!
        };
    }

    function setGroups(next: readonly DeckChannelGroup[]): void {
        groups = next;
        count.textContent = formatMessage(msg.groupsCountTotal, { count: groups.length });
        empty.hidden = groups.length > 0;
        const ids = new Set(groups.map(({ id }) => id));
        for (const [id, row] of rows) {
            if (ids.has(id)) continue;
            row.element.remove();
            rows.delete(id);
        }

        let position = list.firstElementChild;
        for (const { id, name, channelIds } of sortChannelGroups(groups, locale)) {
            const row = rows.get(id) ?? createRow(id);
            rows.set(id, row);
            const label = formatGroupChannelCount(locale, channelIds.length);
            row.name.textContent = name;
            row.name.title = name;
            row.count.textContent = label;
            row.open.setAttribute('aria-label', formatMessage(msg.groupOpenAria, { name, count: label }));
            row.remove.title = formatMessage(msg.groupDeleteAria, { name });
            row.remove.setAttribute('aria-label', row.remove.title);
            if (row.element !== position) list.insertBefore(row.element, position);
            position = row.element.nextElementSibling;
        }
    }

    async function create(): Promise<void> {
        if (saving) return;
        const name = input.value;
        const validation = validateChannelGroupName(groups, name);
        if (!validation.ok) {
            showError(validation.reason);
            input.focus();
            return;
        }

        const session = formSession;
        saving = true;
        submit.disabled = true;
        const result = await options.onCreateGroup(name);
        saving = false;
        submit.disabled = false;
        if (session !== formSession) return;
        if (!result.ok) {
            showError(result.reason, name);
            input.focus();
            return;
        }
        closeCreateForm();
        focusGroup(result.groupId);
    }

    form.addEventListener('submit', (event) => { event.preventDefault(); void create(); });
    input.addEventListener('input', () => {
        const result = validateChannelGroupName(groups, input.value);
        showError(result.ok || result.reason === 'empty' ? undefined : result.reason);
    });
    form.addEventListener('keydown', (event) => {
        event.stopPropagation();
        if (event.key === 'Escape') {
            event.preventDefault();
            closeCreateForm(true);
        }
    });
    for (const type of ['keyup', 'keypress']) {
        form.addEventListener(type, (event) => event.stopPropagation());
    }
    add.addEventListener('click', openCreateForm);
    empty.querySelector('button')!.addEventListener('click', openCreateForm);
    element.querySelector('#groups-cancel')!.addEventListener('click', () => closeCreateForm(true));
    setGroups([]);

    return { element, setGroups, openCreateForm, closeCreateForm, focusGroup };
}
