import { getDeckMessages, type SupportedLocale } from '../../shared/i18n';
import type { DeckChannelGroup } from '../../shared/types';
import { sortChannelGroups } from '../deck-store';
import { getFocusedElement } from './modal-focus';

interface PickerOptions {
    locale: SupportedLocale;
    isMember: (group: DeckChannelGroup) => boolean;
    onAdd: (groupId: string) => void;
    onCreateGroup: () => void;
}

export function createChannelGroupsPicker(options: PickerOptions) {
    const msg = getDeckMessages(options.locale);
    const element = document.createElement('section');
    element.className = 'channel-groups-picker';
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
    hint.tabIndex = -1;
    hint.setAttribute('role', 'status');
    const create = document.createElement('button');
    create.type = 'button';
    create.className = 'deck-control btn-add';
    create.textContent = msg.channelGroupsPopoverCreate;
    create.addEventListener('click', options.onCreateGroup);
    empty.append(hint, create);
    const body = document.createElement('div');
    body.className = 'channel-groups-picker-body';
    body.append(list, empty);
    element.append(title, body);

    const buttons = new Map<string, HTMLButtonElement>();

    function focusTarget(): HTMLElement {
        return list.querySelector('button') ?? (create.hidden ? hint : create);
    }

    function focus(groupId?: string): void {
        (groupId ? buttons.get(groupId) ?? focusTarget() : focusTarget()).focus();
    }

    function update(groups: readonly DeckChannelGroup[]): void {
        const focused = getFocusedElement(element);
        const hadFocus = element.contains(focused);
        const neighbors = focused instanceof HTMLButtonElement && list.contains(focused)
            ? [focused.nextElementSibling, focused.previousElementSibling] : [];
        const available = sortChannelGroups(groups.filter((group) => !options.isMember(group)), options.locale);
        const ids = new Set(available.map(({ id }) => id));
        for (const [id, button] of buttons) {
            if (ids.has(id)) continue;
            button.remove();
            buttons.delete(id);
        }

        let position = list.firstElementChild;
        for (const { id, name } of available) {
            let button = buttons.get(id);
            if (!button) {
                button = document.createElement('button');
                button.type = 'button';
                button.className = 'popover-item';
                button.append(document.createElement('span'));
                button.addEventListener('click', () => options.onAdd(id));
                buttons.set(id, button);
            }
            button.firstElementChild!.textContent = name;
            button.title = name;
            if (button !== position) list.insertBefore(button, position);
            position = button.nextElementSibling;
        }

        empty.hidden = available.length > 0;
        create.hidden = groups.length > 0;
        hint.textContent = groups.length ? msg.channelGroupsPopoverAllAssigned : msg.channelGroupsPopoverEmpty;

        if (hadFocus && !(focused === create && !create.hidden)
            && !(focused === hint && !empty.hidden) && !list.contains(focused)) {
            const next = neighbors.find((item): item is HTMLElement => item instanceof HTMLElement && list.contains(item));
            (next ?? focusTarget()).focus();
        } else if (hadFocus && focused instanceof HTMLElement && !element.matches(':focus-within')) {
            focused.focus({ preventScroll: true });
        }
    }

    return { element, update, focus, focusTarget };
}
