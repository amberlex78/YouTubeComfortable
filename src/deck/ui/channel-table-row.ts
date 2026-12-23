import { formatMessage, type DeckMessages } from '../../shared/i18n';
import type { DeckChannelGroup, SubscriptionChannel } from '../../shared/types';
import { getCanonicalChannelId, resolveSubscriptionChannelId } from '../deck-store';
import { createChannelAvatarElement } from './avatar';
import { iconMarkup } from './icons';
import { getFocusedElement } from './modal-focus';

export interface RenderChannelGroupChipsOptions {
    channel: SubscriptionChannel;
    channelId: string;
    memberships: readonly DeckChannelGroup[];
    editing: boolean;
    messages: DeckMessages;
    onRemoveGroup: (groupId: string) => void;
}

export interface CreateChannelTableRowOptions {
    channel: SubscriptionChannel;
    isPending: boolean;
    memberships: readonly DeckChannelGroup[];
    editing: boolean;
    messages: DeckMessages;
    onOpenGroupPicker: (channel: SubscriptionChannel) => void;
    onRemoveGroup: (channel: SubscriptionChannel, channelId: string, groupId: string) => void;
    onUnsubscribe: (channel: SubscriptionChannel) => void;
    onRegisterGroupButton: (channelId: string, button: HTMLButtonElement) => void;
}

export function renderChannelGroupChips(
    content: HTMLElement,
    options: RenderChannelGroupChipsOptions
): void {
    const tagList = content.querySelector<HTMLElement>('.channel-group-chips');
    if (!tagList) {
        throw new Error('Missing channels panel element: .channel-group-chips');
    }

    const { channel, channelId, memberships, editing, messages, onRemoveGroup } = options;
    const chips = document.createDocumentFragment();
    for (const group of memberships) {
        const chip = document.createElement('span');
        chip.className = 'group-chip';
        const name = document.createElement('span');
        name.textContent = group.name;
        chip.title = group.name;
        chip.append(name);
        if (editing) {
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className =
                'deck-control deck-control-compact deck-control-icon deck-control-danger group-chip-remove';
            remove.textContent = '✕';
            const title = channel.title || channel.handle || channelId;
            const label = formatMessage(messages.channelRemoveGroupAria, {
                title,
                group: group.name
            });
            remove.setAttribute('aria-label', label);
            remove.title = label;
            remove.addEventListener('click', () => onRemoveGroup(group.id));
            chip.append(remove);
        }
        chips.append(chip);
    }

    const focused = getFocusedElement(content);
    const focusedChipIndex = Array.from(tagList.querySelectorAll('.group-chip-remove')).findIndex(
        (button) => button === focused
    );
    tagList.replaceChildren(chips);
    if (focusedChipIndex !== -1) {
        (
            tagList.querySelectorAll<HTMLButtonElement>('.group-chip-remove')[focusedChipIndex] ??
            content.querySelector<HTMLButtonElement>('.channel-groups-assign')
        )?.focus({ preventScroll: true });
    }
}

export function createChannelTableRow(
    options: CreateChannelTableRowOptions
): HTMLTableRowElement {
    const {
        channel,
        isPending,
        memberships,
        editing,
        messages,
        onOpenGroupPicker,
        onRemoveGroup,
        onUnsubscribe,
        onRegisterGroupButton
    } = options;

    const channelId = resolveSubscriptionChannelId(channel);
    const canonicalId = getCanonicalChannelId(channel);
    const displayTitle = channel.title || channel.handle || channelId;

    const tr = document.createElement('tr');
    tr.className = isPending ? 'channels-row is-pending' : 'channels-row';
    tr.dataset.channelId = channelId;
    if (isPending) {
        tr.setAttribute('aria-busy', 'true');
    }

    const tdMain = document.createElement('td');
    tdMain.className = 'channels-td-main';

    const identity = document.createElement('div');
    identity.className = 'channels-identity';

    const avatar = createChannelAvatarElement(
        displayTitle,
        channel.avatar,
        'channels-avatar-wrap',
        'avatar-img'
    );

    let titleNode: HTMLElement;
    if (channel.url) {
        const link = document.createElement('a');
        link.className = 'deck-list-name channels-name-link';
        link.href = channel.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = displayTitle;
        link.title = displayTitle;
        titleNode = link;
    } else {
        const span = document.createElement('span');
        span.className = 'deck-list-name';
        span.textContent = displayTitle;
        span.title = displayTitle;
        titleNode = span;
    }

    identity.append(avatar, titleNode);
    tdMain.appendChild(identity);

    const tdGroups = document.createElement('td');
    tdGroups.className = 'channels-td-groups';
    const groupsContent = document.createElement('div');
    groupsContent.className = 'channel-groups-cell';
    const tagList = document.createElement('div');
    tagList.className = 'channel-group-chips';

    const groupButton = document.createElement('button');
    groupButton.type = 'button';
    groupButton.className = 'deck-control deck-control-row deck-control-icon channel-groups-assign';
    groupButton.disabled = !canonicalId;
    groupButton.setAttribute('aria-expanded', 'false');
    const groupLabel = formatMessage(
        memberships.length ? messages.channelEditGroupsAria : messages.channelAssignGroupAria,
        { title: displayTitle }
    );
    groupButton.setAttribute('aria-label', groupLabel);
    groupButton.title = groupLabel;
    groupButton.innerHTML = iconMarkup(memberships.length ? 'pencil' : 'tag');
    if (canonicalId) {
        onRegisterGroupButton(canonicalId, groupButton);
    }
    groupButton.addEventListener('click', () => onOpenGroupPicker(channel));
    groupsContent.append(tagList, groupButton);
    if (canonicalId) {
        renderChannelGroupChips(groupsContent, {
            channel,
            channelId: canonicalId,
            memberships,
            editing,
            messages,
            onRemoveGroup: (groupId) => onRemoveGroup(channel, canonicalId, groupId)
        });
    }
    tdGroups.append(groupsContent);

    const tdAction = document.createElement('td');
    tdAction.className = 'deck-row-actions';

    const unsubscribeBtn = document.createElement('button');
    unsubscribeBtn.type = 'button';
    unsubscribeBtn.className = 'deck-control deck-control-row deck-control-danger btn-unsubscribe';
    unsubscribeBtn.disabled = isPending;
    unsubscribeBtn.setAttribute(
        'aria-label',
        formatMessage(messages.unsubscribeAria, { title: displayTitle })
    );

    if (isPending) {
        const spinner = document.createElement('span');
        spinner.className = 'btn-spinner';
        spinner.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span');
        label.textContent = messages.unsubscribingButton;
        unsubscribeBtn.append(spinner, label);
    } else {
        unsubscribeBtn.textContent = messages.unsubscribeButton;
        unsubscribeBtn.addEventListener('click', () => {
            onUnsubscribe(channel);
        });
    }

    tdAction.appendChild(unsubscribeBtn);
    tr.append(tdMain, tdGroups, tdAction);
    return tr;
}
