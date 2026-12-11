import type { DeckMessages } from '../../shared/i18n';
import { createChannelAvatarElement } from './avatar';
import { iconMarkup } from './icons';

interface SidebarChannel {
    id: string;
    href: string;
    title: string;
    avatar: string;
}

export interface SidebarGroup {
    id: string;
    name: string;
    expanded: boolean;
    channels: readonly SidebarChannel[];
    message: string;
    canRetry: boolean;
}

interface SidebarGroupRow {
    element: HTMLDetailsElement;
    label: HTMLSpanElement;
    body: HTMLDivElement;
    contentKey: string;
}

interface SidebarOptions {
    messages: DeckMessages;
    onToggle: (id: string, expanded: boolean) => void;
    onChannelClick: (event: MouseEvent, id: string) => void;
    onRetry: () => void;
}

export function createSubscriptionGroupsSidebarView(options: SidebarOptions) {
    const { messages, onToggle, onChannelClick, onRetry } = options;
    const element = document.createElement('section');
    element.setAttribute('aria-labelledby', 'subscription-groups-title');
    const heading = document.createElement('h2');
    heading.id = 'subscription-groups-title';
    heading.textContent = messages.sidebarSubscriptionGroups;
    const list = document.createElement('div');
    const saveError = document.createElement('p');
    saveError.setAttribute('role', 'status');
    saveError.hidden = true;
    element.append(heading, list, saveError);
    const rows = new Map<string, SidebarGroupRow>();

    function createRow(id: string): SidebarGroupRow {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        const folder = document.createElement('span');
        folder.className = 'folder';
        folder.setAttribute('aria-hidden', 'true');
        folder.innerHTML = iconMarkup('folder');
        const label = document.createElement('span');
        label.className = 'label';
        const chevron = document.createElement('span');
        chevron.className = 'chevron';
        chevron.setAttribute('aria-hidden', 'true');
        const body = document.createElement('div');

        summary.append(folder, label, chevron);
        summary.addEventListener('click', (event) => {
            event.preventDefault();
            onToggle(id, !details.open);
        });
        details.append(summary, body);
        return { element: details, label, body, contentKey: '' };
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
            const label = document.createElement('span');
            label.className = 'label';
            label.textContent = channel.title;
            link.append(createChannelAvatarElement(channel.title, channel.avatar), label);
            link.addEventListener('click', (event) => onChannelClick(event, channel.id));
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

    function render(groups: readonly SidebarGroup[], showSaveError: boolean): void {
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
            row.element.open = group.expanded;
            if (group.expanded) updateRowContent(row, group);
            if (row.element !== position) list.insertBefore(row.element, position);
            position = row.element.nextElementSibling;
        }
        saveError.hidden = !showSaveError;
        saveError.textContent = showSaveError ? messages.groupSaveError : '';
    }

    return { element, render };
}
