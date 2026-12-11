import { formatMessage, getDeckMessages, type SupportedLocale } from '../../shared/i18n';
import type { DeckChannelGroup } from '../../shared/types';
import { filterChannelGroups, sortChannelGroups, validateChannelGroupName } from '../deck-store';
import { MAX_GROUP_NAME_LENGTH } from '../../shared/storage-schema';
import type { SaveGroupOutcome } from './group-form';
import { createSearchField } from './search-field';
import { getFocusedElement } from './modal-focus';

interface ChannelGroupPickerOptions {
    locale: SupportedLocale;
    mode?: 'add' | 'toggle';
    isMember?: (group: DeckChannelGroup) => boolean;
    onMembership: (groupId: string, member: boolean) => Promise<boolean>;
    onCreate: (name: string) => Promise<SaveGroupOutcome>;
    onLayoutChange: () => void;
    onClose: () => void;
}

export function createChannelGroupPicker(options: ChannelGroupPickerOptions) {
    const msg = getDeckMessages(options.locale);
    const addOnly = options.mode === 'add';
    const element = document.createElement('section');
    element.className = 'channel-groups-picker channel-page-groups';
    element.classList.toggle('channel-groups-add-picker', addOnly);
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-label', msg.tabGroupsLabel);
    element.innerHTML = `
        <div class="channel-groups-picker-body">
            <p class="popover-empty" role="status" hidden></p>
            <div class="popover-list"></div>
        </div>
        <div class="channel-page-groups-footer">
            <div class="group-form-error" role="alert"></div>
            <button type="button" class="deck-control btn-add channel-group-create" hidden><span></span></button>
        </div>
    `;
    const hint = element.querySelector<HTMLParagraphElement>('p')!;
    const list = element.querySelector<HTMLDivElement>('.popover-list')!;
    const error = element.querySelector<HTMLDivElement>('[role="alert"]')!;
    const create = element.querySelector<HTMLButtonElement>('.channel-group-create')!;
    const rows = new Map<string, HTMLButtonElement>();
    const pending = new Set<string>();
    let groups: readonly DeckChannelGroup[] = [];
    let channelId = '';
    let message = '';
    let saving = false;
    const search = createSearchField({
        id: 'channel-groups-search',
        placeholder: msg.channelGroupsSearchOrCreate,
        clearLabel: msg.clearSearchAria,
        onChange: () => {
            error.textContent = '';
            render();
        },
        onEscapeEmpty: options.onClose
    });
    search.input.setAttribute('aria-describedby', 'channel-groups-error');
    error.id = 'channel-groups-error';
    const done = document.createElement('button');
    done.type = 'button';
    done.className = 'deck-control btn-add';
    done.textContent = msg.channelGroupsDone;
    done.addEventListener('click', options.onClose);
    create.before(search.element);
    create.after(done);

    function isMember(group: DeckChannelGroup): boolean {
        return options.isMember?.(group) ?? group.channelIds.includes(channelId);
    }

    function render(): void {
        const query = search.input.value;
        const validation = validateChannelGroupName(groups, query);
        const showCreate = validation.ok;
        const focused = getFocusedElement(element);
        if (!showCreate && focused === create) search.input.focus({ preventScroll: true });
        create.hidden = !showCreate;
        done.classList.toggle('btn-add', !showCreate);
        done.classList.toggle('confirm-btn-cancel', showCreate);
        create.setAttribute('aria-disabled', String(saving));
        create.firstElementChild!.textContent = showCreate
            ? formatMessage(msg.channelGroupsCreateNamed, { name: validation.name }) : '';
        const tooLong = !validation.ok && validation.reason === 'tooLong';
        search.input.setAttribute('aria-invalid', String(tooLong));
        if (tooLong) error.textContent = formatMessage(msg.groupNameErrorTooLong, { max: MAX_GROUP_NAME_LENGTH });
        const available = channelId ? sortChannelGroups(filterChannelGroups(groups.filter((group) => !addOnly || !isMember(group)), query), options.locale) : [];
        const allAssigned = addOnly && groups.length > 0 && groups.every(isMember) && !query.trim();
        const hintText = message || (allAssigned ? msg.channelGroupsPopoverAllAssigned : '') || (channelId && groups.length && !available.length
            ? formatMessage(msg.groupsNoSearchResults, { query: query.trim() }) : '');
        if (hint.textContent !== hintText) hint.textContent = hintText;
        hint.hidden = !hintText;
        const ids = new Set(available.map((group) => group.id));
        for (const [groupId, row] of rows) {
            if (ids.has(groupId)) continue;
            if (focused && row.contains(focused)) search.input.focus({ preventScroll: true });
            row.remove();
            rows.delete(groupId);
        }

        let position = list.firstElementChild;
        for (const group of available) {
            let row = rows.get(group.id);
            if (!row) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'popover-item';
                const name = document.createElement('span');
                name.className = 'channel-page-group-name';
                if (!addOnly) {
                    button.setAttribute('role', 'checkbox');
                    const marker = document.createElement('span');
                    marker.className = 'channel-page-group-check';
                    marker.setAttribute('aria-hidden', 'true');
                    button.append(marker);
                }
                button.append(name);
                rows.set(group.id, button);
                row = button;
                button.addEventListener('click', async () => {
                    if (!channelId || pending.has(group.id)) return;
                    const member = addOnly || button.getAttribute('aria-checked') !== 'true';
                    if (!addOnly) button.setAttribute('aria-checked', String(member));
                    pending.add(group.id);
                    error.textContent = '';
                    if (!await options.onMembership(group.id, member)) {
                        error.textContent = msg.groupSaveError;
                    }
                    pending.delete(group.id);
                    const savedGroup = groups.find(({ id }) => id === group.id);
                    if (!addOnly) button.setAttribute('aria-checked', String(Boolean(savedGroup && isMember(savedGroup))));
                    options.onLayoutChange();
                });
            }
            const name = row.lastElementChild!;
            if (name.textContent !== group.name) name.textContent = group.name;
            if (!addOnly && !pending.has(group.id)) row.setAttribute('aria-checked', String(isMember(group)));
            if (row !== position) list.insertBefore(row, position);
            position = row.nextElementSibling;
        }
        if (focused instanceof HTMLElement && list.contains(focused) && focused !== getFocusedElement(element)) {
            focused.focus({ preventScroll: true });
        }
        options.onLayoutChange();
    }

    async function createGroup(): Promise<void> {
        if (saving) return;
        const query = search.input.value;
        const validation = validateChannelGroupName(groups, query);
        if (!validation.ok) return;
        saving = true;
        error.textContent = '';
        create.setAttribute('aria-disabled', 'true');
        let result: SaveGroupOutcome;
        try {
            result = await options.onCreate(validation.name);
        } catch {
            result = { ok: false, reason: 'saveFailed' };
        }
        saving = false;
        if (result.ok) {
            if (search.input.value === query) search.reset();
        } else {
            const errors = {
                empty: msg.groupNameErrorEmpty,
                duplicate: formatMessage(msg.groupNameErrorDuplicate, { name: validation.name }),
                tooLong: formatMessage(msg.groupNameErrorTooLong, { max: MAX_GROUP_NAME_LENGTH }),
                saveFailed: msg.groupSaveError
            };
            error.textContent = errors[result.reason];
        }
        render();
        search.input.focus({ preventScroll: true });
    }

    create.addEventListener('click', () => { void createGroup(); });
    search.input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.isComposing) {
            event.preventDefault();
            void createGroup();
        }
    });

    function update(next: readonly DeckChannelGroup[], id: string, hintMessage: string): void {
        groups = next;
        channelId = id;
        message = hintMessage;
        render();
    }

    function fitRows(maxContentHeight: number): void {
        const row = list.firstElementChild;
        if (!(row instanceof HTMLElement)) {
            list.style.removeProperty('max-height');
            return;
        }
        const footer = element.querySelector<HTMLElement>('.channel-page-groups-footer')!;
        const rowHeight = row.getBoundingClientRect().height;
        const available = Math.max(0, maxContentHeight - footer.getBoundingClientRect().height);
        const count = Math.min(addOnly ? 7 : Infinity, Math.floor(available / rowHeight));
        list.style.maxHeight = `${count * rowHeight}px`;
    }

    function focus(groupId?: string): void {
        (groupId ? rows.get(groupId) ?? search.input : search.input).focus({ preventScroll: true });
    }

    return { element, update, fitRows, focus, focusTarget: () => search.input };

}
