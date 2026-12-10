import { getDeckMessages, type SupportedLocale } from '../../shared/i18n';
import type { DeckChannelGroup } from '../../shared/types';
import { sortChannelGroups } from '../deck-store';
import { getFocusedElement } from './modal-focus';

interface PickerOptions {
    locale: SupportedLocale;
    channelId: string;
    isPending: (groupId: string) => boolean | undefined;
    onSelect: (groupId: string, member: boolean) => void;
    onCreateGroup: () => void;
}

export function createChannelGroupsPicker(options: PickerOptions) {
    const msg = getDeckMessages(options.locale);
    const element = document.createElement('section');
    const title = document.createElement('h3');
    title.className = 'popover-title';
    title.id = 'channel-groups-picker-title';
    title.textContent = msg.channelGroupsPopoverTitle;
    element.setAttribute('role', 'group');
    element.setAttribute('aria-labelledby', title.id);
    const list = document.createElement('div');
    list.className = 'popover-list';
    const empty = document.createElement('div');
    empty.className = 'popover-empty';
    const hint = document.createElement('p');
    hint.textContent = msg.channelGroupsPopoverEmpty;
    const create = document.createElement('button');
    create.type = 'button';
    create.className = 'deck-control btn-add';
    create.textContent = msg.channelGroupsPopoverCreate;
    create.addEventListener('click', options.onCreateGroup);
    empty.append(hint, create);
    element.append(title, list, empty);

    const rows = new Map<string, { label: HTMLLabelElement; input: HTMLInputElement; name: HTMLSpanElement }>();

    function update(groups: readonly DeckChannelGroup[]): void {
        const focused = getFocusedElement(element);
        const hadFocus = element.contains(focused);
        const ids = new Set(groups.map(({ id }) => id));
        for (const [id, row] of rows) {
            if (ids.has(id)) continue;
            row.label.remove();
            rows.delete(id);
        }
        let position = list.firstElementChild;
        for (const { id, name, channelIds } of sortChannelGroups(groups, options.locale)) {
            let row = rows.get(id);
            if (!row) {
                const label = document.createElement('label');
                label.className = 'popover-item';
                const input = document.createElement('input');
                input.type = 'checkbox';
                input.addEventListener('change', () => options.onSelect(id, input.checked));
                label.addEventListener('mousedown', (event) => {
                    // Keep focus inside the popover until the label activates the checkbox on click.
                    if (event.button === 0 && event.target !== input) event.preventDefault();
                });
                const name = document.createElement('span');
                label.append(input, name);
                row = { label, input, name };
                rows.set(id, row);
            }
            row.name.textContent = name;
            row.name.title = name;
            row.input.checked = options.isPending(id) ?? channelIds.includes(options.channelId);
            if (row.label !== position) list.insertBefore(row.label, position);
            position = row.label.nextElementSibling;
        }
        empty.hidden = groups.length !== 0;
        if (hadFocus && !element.matches(':focus-within')) {
            const next = focused instanceof HTMLElement && list.contains(focused)
                ? focused : list.querySelector('input') ?? create;
            next.focus({ preventScroll: true });
        }
    }

    return { element, update };
}
