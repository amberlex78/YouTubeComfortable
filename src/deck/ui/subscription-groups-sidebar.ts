import type { DeckMessages } from '../../shared/i18n';
import { createAnchoredPopover } from './anchored-popover';
import { createChannelAvatarElement } from './avatar';
import { iconMarkup } from './icons';
import { createNewContentDot } from './new-content-dot';

interface SidebarChannel {
    id: string;
    href: string;
    title: string;
    avatar: string;
    active: boolean;
    hasNewContent: boolean;
    isLive: boolean;
}

export interface SidebarGroup {
    id: string;
    name: string;
    expanded: boolean;
    channelCount: number | null;
    channels: readonly SidebarChannel[];
    message: string;
    canRetry: boolean;
    hasNewContent: boolean;
    isLive: boolean;
}

interface SidebarGroupRow {
    element: HTMLDetailsElement;
    folder: HTMLSpanElement;
    label: HTMLSpanElement;
    count: HTMLSpanElement;
    dot: HTMLSpanElement;
    liveIndicator: HTMLSpanElement;
    body: HTMLDivElement;
    contentKey: string;
}

interface SidebarOptions {
    messages: DeckMessages;
    onToggle: (id: string, expanded: boolean) => void;
    onToggleAll: (expanded: boolean) => void;
    onToggleCounts: (visible: boolean) => void;
    onChannelClick: (event: MouseEvent, id: string, href: string) => void;
    onRetry: () => void;
}

export function createSubscriptionGroupsSidebarView(options: SidebarOptions) {
    const { messages, onToggle, onToggleAll, onToggleCounts, onChannelClick, onRetry } = options;
    const element = document.createElement('section');
    element.setAttribute('aria-labelledby', 'subscription-groups-title');
    const header = document.createElement('header');
    const heading = document.createElement('h2');
    heading.id = 'subscription-groups-title';
    heading.textContent = messages.sidebarSubscriptionGroups;
    const list = document.createElement('div');
    list.id = 'subscription-groups-list';
    const toggleAll = document.createElement('button');
    toggleAll.type = 'button';
    toggleAll.className = 'header-button';
    toggleAll.setAttribute('aria-controls', list.id);
    let allExpanded = false;
    toggleAll.addEventListener('click', () => onToggleAll(!allExpanded));

    const popover = createAnchoredPopover(element);
    popover.element.id = 'subscription-groups-options';
    popover.element.setAttribute('role', 'menu');
    popover.element.setAttribute('aria-label', messages.sidebarGroupOptions);
    const menuButton = document.createElement('button');
    menuButton.type = 'button';
    menuButton.className = 'header-button header-menu-button';
    menuButton.setAttribute('aria-label', messages.sidebarGroupOptions);
    menuButton.setAttribute('aria-haspopup', 'menu');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-controls', popover.element.id);
    menuButton.title = messages.sidebarGroupOptions;
    menuButton.innerHTML = iconMarkup('moreVertical');

    const toggleCounts = document.createElement('button');
    toggleCounts.type = 'button';
    toggleCounts.className = 'sidebar-menu-item';
    toggleCounts.setAttribute('role', 'menuitemcheckbox');
    toggleCounts.setAttribute('aria-controls', list.id);
    toggleCounts.innerHTML = iconMarkup('check');
    toggleCounts.prepend(messages.sidebarShowGroupCounts);
    function closeMenu(): void {
        popover.close();
        menuButton.focus({ preventScroll: true });
    }
    toggleCounts.addEventListener('click', () => {
        closeMenu();
        onToggleCounts(toggleCounts.getAttribute('aria-checked') !== 'true');
    });
    const openMenu = () => popover.open({ getAnchor: () => menuButton, content: toggleCounts, followAnchor: true });
    menuButton.addEventListener('click', () => {
        if (popover.element.hidden) openMenu();
        else closeMenu();
    });
    menuButton.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            event.stopPropagation();
            openMenu();
        }
    });
    toggleCounts.addEventListener('keydown', (event) => {
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) event.preventDefault();
    });
    const actions = document.createElement('div');
    actions.className = 'header-actions';
    actions.append(toggleAll, menuButton, popover.element);
    header.append(heading, actions);
    const saveError = document.createElement('p');
    saveError.setAttribute('role', 'status');
    saveError.hidden = true;
    element.append(header, list, saveError);
    const rows = new Map<string, SidebarGroupRow>();

    function createLiveIndicator(): HTMLSpanElement {
        const indicator = document.createElement('span');
        indicator.className = 'live-indicator';
        indicator.setAttribute('role', 'img');
        indicator.setAttribute('aria-label', messages.sidebarLive);
        indicator.title = messages.sidebarLive;
        indicator.innerHTML = iconMarkup('live');
        return indicator;
    }

    function createRow(id: string): SidebarGroupRow {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        const folder = document.createElement('span');
        folder.className = 'folder';
        folder.setAttribute('aria-hidden', 'true');
        folder.innerHTML = iconMarkup('folder');
        const label = document.createElement('span');
        label.className = 'label';
        const count = document.createElement('span');
        count.className = 'channel-count';
        const chevron = document.createElement('span');
        chevron.className = 'chevron';
        chevron.setAttribute('aria-hidden', 'true');
        const body = document.createElement('div');

        const dot = createNewContentDot(messages.sidebarNewContent);
        const liveIndicator = createLiveIndicator();
        summary.append(folder, label, liveIndicator, dot, count, chevron);
        summary.addEventListener('click', (event) => {
            event.preventDefault();
            onToggle(id, !details.open);
        });
        details.append(summary, body);
        return { element: details, folder, label, count, dot, liveIndicator, body, contentKey: '' };
    }

    function updateRowContent(row: SidebarGroupRow, group: SidebarGroup): void {
        const contentKey = JSON.stringify([group.channels, group.message, group.canRetry]);
        if (row.contentKey === contentKey) return;
        row.contentKey = contentKey;
        const contents = document.createDocumentFragment();
        for (const channel of group.channels) {
            const link = document.createElement('a');
            link.href = channel.href;
            link.title = channel.title;
            if (channel.active) link.setAttribute('aria-current', 'page');
            const label = document.createElement('span');
            label.className = 'label';
            label.textContent = channel.title;
            link.append(createChannelAvatarElement(channel.title, channel.avatar), label);
            if (channel.isLive) link.append(createLiveIndicator());
            else if (channel.hasNewContent) link.append(createNewContentDot(messages.sidebarNewContent));
            link.addEventListener('click', (event) => onChannelClick(event, channel.id, channel.href));
            contents.append(link);
        }
        if (group.message) {
            const message = document.createElement('p');
            message.textContent = group.message;
            contents.append(message);
        }
        if (group.canRetry) {
            const retry = document.createElement('button');
            retry.type = 'button';
            retry.textContent = messages.retry;
            retry.addEventListener('click', onRetry);
            contents.append(retry);
        }
        row.body.replaceChildren(contents);
    }

    function render(groups: readonly SidebarGroup[], showSaveError: boolean, showCounts: boolean): void {
        toggleCounts.setAttribute('aria-checked', String(showCounts));
        if (!groups.length) popover.close();
        const nextAllExpanded = groups.length > 0 && groups.every((group) => group.expanded);
        if (nextAllExpanded !== allExpanded || !toggleAll.firstChild) {
            allExpanded = nextAllExpanded;
            const action = allExpanded ? messages.sidebarCollapseAll : messages.sidebarExpandAll;
            toggleAll.setAttribute('aria-label', action);
            toggleAll.title = action;
            toggleAll.innerHTML = iconMarkup(allExpanded ? 'chevronsUp' : 'chevronsDown');
        }
        const ids = new Set(groups.map(({ id }) => id));
        for (const [id, row] of rows) {
            if (ids.has(id)) continue;
            row.element.remove();
            rows.delete(id);
        }

        let position = list.firstElementChild;
        for (const group of groups) {
            const row = rows.get(group.id) ?? createRow(group.id);
            rows.set(group.id, row);
            row.label.textContent = group.name;
            row.label.title = group.name;
            row.count.hidden = !showCounts || group.channelCount === null;
            row.count.textContent = group.channelCount?.toString() ?? '';
            row.element.open = group.expanded;
            row.folder.innerHTML = iconMarkup(group.expanded ? 'folderOpen' : 'folder');
            row.dot.hidden = group.expanded || !group.hasNewContent;
            row.liveIndicator.hidden = group.expanded || !group.isLive;
            if (group.expanded) updateRowContent(row, group);
            if (row.element !== position) list.insertBefore(row.element, position);
            position = row.element.nextElementSibling;
        }
        saveError.hidden = !showSaveError;
        saveError.textContent = showSaveError ? messages.groupSaveError : '';
    }

    return { element, render };
}
