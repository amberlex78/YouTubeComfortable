import { formatGroupChannelCount, formatMessage, getDeckMessages, type SupportedLocale } from '../../shared/i18n';
import { MAX_GROUP_NAME_LENGTH } from '../../shared/storage-schema';
import type { ChannelGroupNameError, DeckChannelGroup } from '../../shared/types';
import { filterChannelGroups, sortChannelGroups, validateChannelGroupName } from '../deck-store';
import { iconMarkup } from './icons';
import { getFocusedElement, isolateKeyEvents } from './modal-focus';
import { createSearchField } from './search-field';
import { createSortHeader } from './sort-header';

export type SaveGroupOutcome =
    | { ok: true; groupId: string }
    | { ok: false; reason: ChannelGroupNameError | 'saveFailed' };

interface GroupsPanelOptions {
    locale: SupportedLocale;
    onSaveGroup: (name: string, editingGroupId?: string) => Promise<SaveGroupOutcome>;
    onOpenGroup: (groupId: string) => void;
    onDeleteGroup: (groupId: string) => void;
}

interface GroupRow {
    element: HTMLTableRowElement;
    open: HTMLButtonElement;
    name: HTMLElement;
    count: HTMLElement;
    edit: HTMLButtonElement;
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
                <div class="deck-page-toolbar-meta">
                    <span class="deck-control deck-count-badge" id="groups-count"></span>
                    <button class="deck-control btn-add" type="button" id="groups-add" aria-expanded="false" aria-controls="groups-form">${msg.groupsAddButton}</button>
                </div>
            </div>
            <div class="deck-card">
                <form class="group-form" id="groups-form" hidden novalidate>
                    <label for="groups-name">${msg.groupNameLabel}</label>
                    <div class="group-form-controls">
                        <input class="search-input" id="groups-name" type="text" maxlength="${MAX_GROUP_NAME_LENGTH}" autocomplete="off" aria-describedby="groups-error">
                        <button class="deck-control btn-add" type="submit">${msg.groupCreateSubmit}</button>
                        <button class="deck-control confirm-btn-cancel" type="button" id="groups-cancel">${msg.cancel}</button>
                    </div>
                    <div class="group-form-error" id="groups-error" role="alert"></div>
                </form>
                <div class="state-box deck-card-state groups-empty" id="groups-empty">
                    ${iconMarkup('folder')}
                    <strong>${msg.groupsEmptyTitle}</strong>
                    <div>${msg.groupsEmptyHint}</div>
                    <button class="deck-control btn-add" type="button">${msg.groupsCreateFirst}</button>
                </div>
                <div class="deck-table-wrap" id="groups-table" hidden>
                    <table class="deck-table">
                        <thead>
                            <tr>
                                <th scope="col" class="groups-th-action"><span class="sr-only">${msg.columnActionsHeader}</span></th>
                            </tr>
                        </thead>
                        <tbody id="groups-list"></tbody>
                    </table>
                    <div class="state-box" id="groups-no-results" hidden>
                        <div role="status"></div>
                        <button class="retry-btn" type="button">${msg.clearSearchAria}</button>
                    </div>
                </div>
            </div>
        </div>
    `;

    const add = element.querySelector<HTMLButtonElement>('#groups-add')!;
    const count = element.querySelector<HTMLElement>('#groups-count')!;
    const empty = element.querySelector<HTMLElement>('#groups-empty')!;
    const list = element.querySelector<HTMLTableSectionElement>('#groups-list')!;
    const table = element.querySelector<HTMLElement>('#groups-table')!;
    const noResults = element.querySelector<HTMLElement>('#groups-no-results')!;
    const noResultsText = noResults.querySelector<HTMLElement>('[role="status"]')!;
    const form = element.querySelector<HTMLFormElement>('#groups-form')!;
    const input = element.querySelector<HTMLInputElement>('#groups-name')!;
    const submit = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
    const error = element.querySelector<HTMLElement>('#groups-error')!;
    const rows = new Map<string, GroupRow>();
    let groups: readonly DeckChannelGroup[] = [];
    let saving = false;
    let formSession = 0;
    let editingGroupId: string | undefined;

    const search = createSearchField({
        id: 'groups-search-input',
        placeholder: msg.groupsSearchPlaceholder,
        clearLabel: msg.clearSearchAria,
        onChange: render
    });
    element.querySelector('.deck-page-toolbar')!.prepend(search.element);

    const sort = createSortHeader(msg.columnTitleHeader, render);
    element.querySelector('thead tr')!.prepend(sort.element);
    noResults.querySelector('button')!.addEventListener('click', search.clear);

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

    function formTrigger(): HTMLButtonElement {
        return (editingGroupId && rows.get(editingGroupId)?.edit) || add;
    }

    function openForm(group?: DeckChannelGroup): void {
        if (form.hidden || editingGroupId !== group?.id) {
            formSession++;
            formTrigger().setAttribute('aria-expanded', 'false');
            editingGroupId = group?.id;
            input.value = group?.name ?? '';
            submit.textContent = group ? msg.groupRenameSubmit : msg.groupCreateSubmit;
            showError();
        }
        form.hidden = false;
        formTrigger().setAttribute('aria-expanded', 'true');
        input.focus();
    }

    function openCreateForm(): void {
        openForm();
    }

    function closeForm(restoreFocus = false): void {
        if (form.hidden) return;
        const trigger = formTrigger();
        formSession++;
        form.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
        editingGroupId = undefined;
        input.value = '';
        showError();
        if (restoreFocus) {
            (trigger.getClientRects().length ? trigger : search.input).focus();
        }
    }

    function focusGroup(groupId?: string): void {
        const row = groupId ? rows.get(groupId) : undefined;
        (row && !row.element.hidden ? row.open : add).focus();
    }

    function createRow(id: string): GroupRow {
        const row = document.createElement('tr');
        row.className = 'group-row';
        row.innerHTML = `
            <td>
                <button class="group-row-main" type="button" aria-haspopup="dialog">
                    ${iconMarkup('folder')}<span class="deck-list-name group-row-name"></span><span class="deck-control deck-control-row deck-count-badge group-count-badge"></span>
                </button>
            </td>
            <td class="deck-row-actions">
                <div class="group-row-actions">
                    <button type="button" class="deck-control deck-control-row deck-control-icon group-edit-btn" aria-expanded="false" aria-controls="groups-form">${iconMarkup('pencil')}</button>
                    <button type="button" class="deck-control deck-control-row deck-control-icon deck-control-danger group-delete-btn">✕</button>
                </div>
            </td>
        `;
        const open = row.querySelector<HTMLButtonElement>('.group-row-main')!;
        const edit = row.querySelector<HTMLButtonElement>('.group-edit-btn')!;
        const remove = row.querySelector<HTMLButtonElement>('.group-delete-btn')!;
        open.addEventListener('click', () => options.onOpenGroup(id));
        edit.addEventListener('click', () => {
            const group = groups.find((group) => group.id === id);
            if (group) openForm(group);
        });
        remove.addEventListener('click', () => options.onDeleteGroup(id));
        return {
            element: row, open, edit, remove,
            name: row.querySelector('.group-row-name')!,
            count: row.querySelector('.group-count-badge')!
        };
    }

    function render(): void {
        const query = search.input.value.trim();
        const filtered = filterChannelGroups(groups, query);
        const visibleIds = new Set(filtered.map(({ id }) => id));
        const focused = getFocusedElement(element);
        const previousRows = Array.from(list.rows).filter((row) => !row.hidden);
        const focusedIndex = previousRows.findIndex((row) => row.contains(focused));

        count.textContent = query && groups.length
            ? formatMessage(msg.listCountFiltered, { shown: filtered.length, total: groups.length })
            : formatMessage(msg.groupsCountTotal, { count: groups.length });
        empty.hidden = groups.length > 0;
        table.hidden = groups.length === 0;
        noResults.hidden = !groups.length || !!filtered.length;
        if (!noResults.hidden) {
            noResultsText.textContent = formatMessage(msg.groupsNoSearchResults, { query });
        }
        const ids = new Set(groups.map(({ id }) => id));
        for (const [id, row] of rows) {
            if (ids.has(id)) continue;
            row.element.remove();
            rows.delete(id);
        }

        let position = list.firstElementChild;
        for (const { id, name, channelIds } of sortChannelGroups(groups, locale, sort.direction)) {
            const row = rows.get(id) ?? createRow(id);
            rows.set(id, row);
            row.element.hidden = !visibleIds.has(id);
            const label = formatGroupChannelCount(locale, channelIds.length);
            row.name.textContent = name;
            row.name.title = name;
            row.count.textContent = label;
            row.open.setAttribute('aria-label', formatMessage(msg.groupOpenAria, { name, count: label }));
            row.edit.title = formatMessage(msg.groupRenameAria, { name });
            row.edit.setAttribute('aria-label', row.edit.title);
            row.remove.title = formatMessage(msg.groupDeleteAria, { name });
            row.remove.setAttribute('aria-label', row.remove.title);
            if (row.element !== position) list.insertBefore(row.element, position);
            position = row.element.nextElementSibling;
        }

        if (focusedIndex !== -1 && focused instanceof HTMLElement) {
            if (!focused.isConnected) {
                const neighbors = [
                    ...previousRows.slice(focusedIndex + 1),
                    ...previousRows.slice(0, focusedIndex).reverse()
                ];
                const neighbor = neighbors.find((row) => row.isConnected && !row.hidden);
                (neighbor?.querySelector<HTMLButtonElement>('.group-row-main') ?? add).focus();
            } else if (getFocusedElement(element) !== focused && focused.getClientRects().length) {
                focused.focus({ preventScroll: true });
            }
        }
    }

    function setGroups(next: readonly DeckChannelGroup[]): void {
        groups = next;
        if (editingGroupId && !groups.some(({ id }) => id === editingGroupId)) {
            const hadFormFocus = form.contains(getFocusedElement(element));
            closeForm();
            if (hadFormFocus) add.focus();
        }
        render();
    }

    async function save(): Promise<void> {
        if (saving) return;
        const name = input.value;
        const groupId = editingGroupId;
        const validation = validateChannelGroupName(groups, name, groupId);
        if (!validation.ok) {
            showError(validation.reason);
            input.focus();
            return;
        }

        const session = formSession;
        saving = true;
        submit.disabled = true;
        const result = await options.onSaveGroup(name, groupId);
        saving = false;
        submit.disabled = false;
        if (session !== formSession) return;
        if (!result.ok) {
            showError(result.reason, name);
            input.focus();
            return;
        }
        if (groupId) {
            closeForm(true);
            return;
        }
        closeForm();
        if (rows.get(result.groupId)?.element.hidden) {
            search.reset();
            render();
        }
        focusGroup(result.groupId);
    }

    form.addEventListener('submit', (event) => { event.preventDefault(); void save(); });
    input.addEventListener('input', () => {
        const result = validateChannelGroupName(groups, input.value, editingGroupId);
        showError(result.ok || result.reason === 'empty' ? undefined : result.reason);
    });
    form.addEventListener('keydown', (event) => {
        event.stopPropagation();
        if (event.key === 'Escape') {
            event.preventDefault();
            closeForm(true);
        }
    });
    isolateKeyEvents(form);
    add.addEventListener('click', openCreateForm);
    empty.querySelector('button')!.addEventListener('click', openCreateForm);
    element.querySelector('#groups-cancel')!.addEventListener('click', () => closeForm(true));
    setGroups([]);

    return { element, setGroups, openCreateForm, closeForm, focusGroup };
}
