import { formatGroupChannelCount, getDeckMessages, type SupportedLocale } from '../../shared/i18n';
import type { ChannelGroupFilter, DeckChannelGroup } from '../../shared/types';
import { sortChannelGroups } from '../deck-store';
import { getFocusedElement } from './modal-focus';

export function createGroupFilterMenu(
    locale: SupportedLocale,
    onSelect: (filter: ChannelGroupFilter) => void
) {
    const msg = getDeckMessages(locale);
    const element = document.createElement('div');
    element.className = 'popover-list';
    element.setAttribute('role', 'menu');
    element.setAttribute('aria-label', msg.groupFilterAria);
    let items: HTMLButtonElement[] = [];

    function focusAt(index: number): void {
        items.forEach((item, i) => { item.tabIndex = i === index ? 0 : -1; });
        items[index]?.focus({ preventScroll: true });
    }

    function update(groups: readonly DeckChannelGroup[], selected: ChannelGroupFilter): void {
        const focused = getFocusedElement(element);
        const focusedKey = focused instanceof HTMLElement && element.contains(focused)
            ? focused.dataset.filterKey : undefined;
        const fragment = document.createDocumentFragment();
        const next: HTMLButtonElement[] = [];
        let selectedIndex = 0;

        function append(filter: ChannelGroupFilter, label: string, count?: string): void {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'popover-item';
            button.setAttribute('role', 'menuitemradio');
            button.dataset.filterKey = filter.kind === 'group' ? `group:${filter.groupId}` : filter.kind;
            const checked = filter.kind === selected.kind
                && (filter.kind !== 'group' || (selected.kind === 'group' && selected.groupId === filter.groupId));
            button.setAttribute('aria-checked', String(checked));
            if (checked) selectedIndex = next.length;
            const name = document.createElement('span');
            name.textContent = label;
            name.title = label;
            button.append(name);
            if (count !== undefined) {
                const badge = document.createElement('span');
                badge.className = 'deck-control deck-control-compact deck-count-badge';
                badge.textContent = count;
                button.append(badge);
            }
            button.addEventListener('click', () => onSelect(filter));
            next.push(button);
            fragment.append(button);
        }

        append({ kind: 'all' }, msg.groupFilterAll);
        append({ kind: 'ungrouped' }, msg.groupFilterUngrouped);
        append({ kind: 'grouped' }, msg.groupFilterGrouped);
        if (groups.length) {
            const divider = document.createElement('hr');
            divider.className = 'popover-separator';
            divider.setAttribute('role', 'separator');
            fragment.append(divider);
        }
        for (const group of sortChannelGroups(groups, locale)) {
            append({ kind: 'group', groupId: group.id }, group.name, formatGroupChannelCount(locale, group.channelIds.length));
        }
        const previousIndex = next.findIndex((item) => item.dataset.filterKey === focusedKey);
        const target = previousIndex < 0 ? selectedIndex : previousIndex;
        items = next;
        items.forEach((item, i) => { item.tabIndex = i === target ? 0 : -1; });
        element.replaceChildren(fragment);
        if (focusedKey) focusAt(target);
    }

    element.addEventListener('keydown', (event) => {
        const index = items.indexOf(event.target as HTMLButtonElement);
        if (index === -1) return;
        const destinations: Record<string, number> = {
            ArrowDown: (index + 1) % items.length,
            ArrowUp: (index + items.length - 1) % items.length,
            Home: 0,
            End: items.length - 1
        };
        const next = destinations[event.key];
        if (typeof next === 'number') {
            event.preventDefault();
            focusAt(next);
        }
    });

    return { element, update };
}
