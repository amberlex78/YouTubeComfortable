import {
    DEFAULT_LOCALE,
    formatMessage,
    getDeckMessages,
    type SupportedLocale
} from '../../shared/i18n';
import type { ChannelGroupFilter, DeckChannelGroup, SubscriptionChannel } from '../../shared/types';
import {
    areChannelGroupsEqual,
    buildChannelGroupIndex,
    filterChannelsByGroup,
    filterSubscriptionChannelsByTitle,
    getCanonicalChannelId,
    resolveChannelGroupFilter,
    resolveSubscriptionChannelId,
    sortChannelGroups,
    sortSubscriptionChannels
} from '../deck-store';
import { createChannelAvatarElement } from './avatar';
import { createAnchoredPopover } from './anchored-popover';
import { createChannelGroupsPicker } from './channel-groups-picker';
import type { SaveGroupOutcome } from './group-form';
import { createGroupFilterMenu } from './group-filter-menu';
import { iconMarkup } from './icons';
import { getFocusedElement } from './modal-focus';
import { createSearchField } from './search-field';
import { createSortHeader } from './sort-header';

export type ChannelsPanelViewState =
    | {
          status: 'loading';
          progressCount?: number;
      }
    | {
          status: 'ready';
          channels: readonly SubscriptionChannel[];
          truncated: boolean;
      }
    | {
          status: 'error';
          message: string;
      }
    | { status: 'loggedOut' };

export interface ChannelsPanelOptions {
    locale?: SupportedLocale;
    onRefresh: () => void;
    onUnsubscribe: (channel: SubscriptionChannel) => void;
    onSetChannelGroup: (channel: SubscriptionChannel, groupId: string, member: boolean) => Promise<boolean>;
    onCreateChannelGroup: (channel: SubscriptionChannel, name: string) => Promise<SaveGroupOutcome>;
}

export interface ChannelsPanel {
    readonly element: HTMLElement;
    setState: (state: ChannelsPanelViewState) => void;
    setChannelPending: (channelId: string, pending: boolean) => void;
    focusSearch: () => void;
    setGroups: (groups: readonly DeckChannelGroup[]) => void;
    closePopovers: () => void;
}

function queryRequired<T extends HTMLElement>(root: ParentNode, selector: string): T {
    const el = root.querySelector<T>(selector);
    if (!el) {
        throw new Error(`Missing channels panel element: ${selector}`);
    }
    return el;
}

export function createChannelsPanel(options: ChannelsPanelOptions): ChannelsPanel {
    const locale = options.locale ?? DEFAULT_LOCALE;
    const msg = getDeckMessages(locale);

    const panel = document.createElement('section');
    panel.className = 'deck-panel';
    panel.id = 'panel-channels';
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', 'tab-channels');
    panel.hidden = true;

    panel.innerHTML = `
        <div class="deck-page-container">
            <div class="deck-page-toolbar">
                <div class="deck-page-toolbar-meta">
                    <span class="deck-control deck-count-badge" id="deck-count-badge" hidden></span>
                    <button type="button" class="deck-control channels-refresh-btn" id="channels-refresh-btn" title="${msg.refreshSubsAria}" aria-label="${msg.refreshSubsAria}">
                        <span class="channels-refresh-icon" id="channels-refresh-icon" aria-hidden="true">↻</span>
                        <span>${msg.refreshSubsButton}</span>
                    </button>
                </div>
            </div>

            <div class="deck-card">
                <div class="state-box deck-card-state" id="channels-state-loading" hidden>
                    <div class="spinner" aria-hidden="true"></div>
                    <div id="channels-loading-label">${msg.loadingSubs}</div>
                </div>

                <div class="state-box deck-card-state" id="channels-state-message" hidden>
                    <div id="channels-message-text"></div>
                    <button type="button" class="retry-btn" id="channels-state-refresh">${msg.retry}</button>
                </div>

                <div class="deck-table-wrap" id="channels-table-wrap" hidden>
                    <table class="deck-table">
                        <thead>
                            <tr>
                                <th scope="col" class="channels-th-groups">
                                    <div class="channels-filter-controls">
                                        <button type="button" class="deck-header-button" id="channels-group-filter-clear" title="${msg.groupFilterAll}" aria-label="${msg.groupFilterAll}" hidden>✕</button>
                                        <button type="button" class="deck-header-button channels-filter-btn" id="channels-group-filter" aria-haspopup="menu" aria-expanded="false" aria-label="${msg.groupFilterAria}">
                                            ${iconMarkup('filter')}<span>${msg.columnGroupsHeader}</span>
                                        </button>
                                    </div>
                                </th>
                                <th scope="col" class="channels-th-action">
                                    <span class="sr-only">${msg.columnActionsHeader}</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody id="channels-tbody"></tbody>
                    </table>
                    <div class="state-box" id="channels-no-results" hidden>
                        <div role="status"></div>
                        <button type="button" class="retry-btn">${msg.resetFilters}</button>
                    </div>
                </div>
            </div>
        </div>
    `;

    const search = createSearchField({
        id: 'channels-search-input',
        placeholder: msg.searchPlaceholder,
        clearLabel: msg.clearSearchAria,
        onChange: render
    });
    const toolbar = queryRequired(panel, '.deck-page-toolbar');
    toolbar.prepend(search.element);
    const sort = createSortHeader(msg.columnTitleHeader, render);
    queryRequired(panel, 'thead tr').prepend(sort.element);
    const countBadge = queryRequired<HTMLElement>(panel, '#deck-count-badge');
    const btnRefresh = queryRequired<HTMLButtonElement>(panel, '#channels-refresh-btn');
    const refreshIcon = queryRequired<HTMLElement>(panel, '#channels-refresh-icon');
    const stateLoading = queryRequired<HTMLElement>(panel, '#channels-state-loading');
    const loadingLabel = queryRequired<HTMLElement>(panel, '#channels-loading-label');
    const stateMessage = queryRequired<HTMLElement>(panel, '#channels-state-message');
    const messageText = queryRequired<HTMLElement>(panel, '#channels-message-text');
    const stateRefresh = queryRequired<HTMLButtonElement>(stateMessage, '#channels-state-refresh');
    const tableWrap = queryRequired<HTMLElement>(panel, '#channels-table-wrap');
    const tbody = queryRequired<HTMLTableSectionElement>(panel, '#channels-tbody');
    const noResults = queryRequired<HTMLElement>(tableWrap, '#channels-no-results');
    const noResultsText = queryRequired<HTMLElement>(noResults, '[role="status"]');

    const filterButton = queryRequired<HTMLButtonElement>(panel, '#channels-group-filter');
    const clearFilterButton = queryRequired<HTMLButtonElement>(panel, '#channels-group-filter-clear');
    const filterLabel = queryRequired<HTMLElement>(filterButton, 'span');
    const popover = createAnchoredPopover(panel);
    panel.append(popover.element);
    const groupButtons = new Map<string, HTMLButtonElement>();
    let picker: ReturnType<typeof createChannelGroupsPicker> | undefined;
    let openPickerId: string | undefined;
    let filterOpen = false;
    let groups: readonly DeckChannelGroup[] = [];
    let groupIndex = buildChannelGroupIndex(groups, locale);
    let groupFilter: ChannelGroupFilter = { kind: 'all' };
    const pendingMembership = new Map<string, Map<string, { member: boolean }>>();

    const filterMenu = createGroupFilterMenu(locale, applyGroupFilter);

    function applyGroupFilter(filter: ChannelGroupFilter): void {
        groupFilter = filter;
        popover.close('escape');
        render();
    }

    function openPicker(channel: SubscriptionChannel): void {
        const channelId = getCanonicalChannelId(channel);
        if (!channelId) return;
        if (openPickerId === channelId) {
            popover.close('escape');
            return;
        }
        popover.close();
        openPickerId = channelId;
        const getCell = () => groupButtons.get(channelId)?.parentElement;
        picker = createChannelGroupsPicker({
            locale,
            channelId,
            isMember: (group) => isGroupMember(channelId, group),
            onCreate: (name) => options.onCreateChannelGroup(channel, name),
            onLayoutChange: () => { if (picker) popover.refresh(); },
            onClose: () => popover.close('escape'),
            onAdd: (groupId) => setMembership(channel, channelId, groupId, true)
        });
        picker.update(groups);
        const cell = getCell();
        if (cell) renderGroupChips(cell, channel, channelId);
        popover.open({
            getAnchor: () => groupButtons.get(channelId),
            getCompanion: getCell,
            content: picker.element,
            focus: picker.focus,
            onPositioned: (height) => picker?.fitRows(height),
            onClose: () => {
                picker = undefined;
                openPickerId = undefined;
                const cell = getCell();
                if (cell) renderGroupChips(cell, channel, channelId);
            }
        });
    }

    function isGroupMember(channelId: string, group: DeckChannelGroup): boolean {
        return pendingMembership.get(channelId)?.get(group.id)?.member ?? group.channelIds.includes(channelId);
    }

    async function setMembership(channel: SubscriptionChannel, channelId: string, groupId: string, member: boolean): Promise<boolean> {
        const changes = pendingMembership.get(channelId) ?? new Map<string, { member: boolean }>();
        const change = { member };
        changes.set(groupId, change);
        pendingMembership.set(channelId, changes);
        updateEditor(member ? undefined : groupId);
        try {
            return await options.onSetChannelGroup(channel, groupId, member);
        } catch {
            return false;
        } finally {
            if (changes.get(groupId) === change) {
                changes.delete(groupId);
                if (!changes.size) pendingMembership.delete(channelId);
                updateEditor();
            }
        }

        function updateEditor(focusGroupId?: string): void {
            if (openPickerId !== channelId || !picker) return;
            const cell = groupButtons.get(channelId)?.parentElement;
            if (cell) renderGroupChips(cell, channel, channelId);
            picker.update(groups);
            popover.reposition();
            if (focusGroupId) picker.focus(focusGroupId);
        }
    }

    function setGroups(next: readonly DeckChannelGroup[]): void {
        if (areChannelGroupsEqual(groups, next)) return;
        groups = next;
        groupIndex = buildChannelGroupIndex(groups, locale);
        groupFilter = resolveChannelGroupFilter(groupFilter, groups);
        render();
        if (filterOpen) {
            filterMenu.update(groups, groupFilter);
            popover.reposition();
        }
    }

    let currentState: ChannelsPanelViewState = { status: 'loading' };
    const pendingChannelIds = new Set<string>();

    function renderGroupChips(content: HTMLElement, channel: SubscriptionChannel, channelId: string): void {
        const editing = openPickerId === channelId;
        const memberships = editing
            ? sortChannelGroups(groups.filter((group) => isGroupMember(channelId, group)), locale)
            : groupIndex.get(channelId) ?? [];
        const chips = document.createDocumentFragment();
        const tagList = queryRequired(content, '.channel-group-chips');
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
                remove.className = 'deck-control deck-control-compact deck-control-icon deck-control-danger group-chip-remove';
                remove.textContent = '✕';
                const title = channel.title || channel.handle || channelId;
                const label = formatMessage(msg.channelRemoveGroupAria, { title, group: group.name });
                remove.setAttribute('aria-label', label);
                remove.title = label;
                remove.addEventListener('click', () => setMembership(channel, channelId, group.id, false));
                chip.append(remove);
            }
            chips.append(chip);
        }
        const focused = getFocusedElement(content);
        const focusedChipIndex = Array.from(tagList.querySelectorAll('.group-chip-remove')).findIndex((button) => button === focused);
        tagList.replaceChildren(chips);
        if (focusedChipIndex !== -1) {
            (tagList.querySelectorAll<HTMLButtonElement>('.group-chip-remove')[focusedChipIndex]
                ?? content.querySelector<HTMLButtonElement>('.channel-groups-assign'))?.focus({ preventScroll: true });
        }
    }

    function createGroupsCell(channel: SubscriptionChannel, title: string): HTMLTableCellElement {
        const cell = document.createElement('td');
        cell.className = 'channels-td-groups';
        const content = document.createElement('div');
        content.className = 'channel-groups-cell';
        const tagList = document.createElement('div');
        tagList.className = 'channel-group-chips';
        const channelId = getCanonicalChannelId(channel);
        const memberships = groupIndex.get(channelId) ?? [];
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'deck-control deck-control-row deck-control-icon channel-groups-assign';
        button.disabled = !channelId;
        button.setAttribute('aria-expanded', 'false');
        const label = formatMessage(memberships.length ? msg.channelEditGroupsAria : msg.channelAssignGroupAria, { title });
        button.setAttribute('aria-label', label);
        button.title = label;
        button.innerHTML = iconMarkup(memberships.length ? 'pencil' : 'tag');
        if (channelId) groupButtons.set(channelId, button);
        button.addEventListener('click', () => openPicker(channel));
        content.append(tagList, button);
        if (channelId) renderGroupChips(content, channel, channelId);
        cell.append(content);
        return cell;
    }

    function createChannelTableRow(channel: SubscriptionChannel): HTMLTableRowElement {
        const channelId = resolveSubscriptionChannelId(channel);
        const isPending = pendingChannelIds.has(channelId);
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

        const tdAction = document.createElement('td');
        tdAction.className = 'deck-row-actions';

        const unsubscribeBtn = document.createElement('button');
        unsubscribeBtn.type = 'button';
        unsubscribeBtn.className = 'deck-control deck-control-row deck-control-danger btn-unsubscribe';
        unsubscribeBtn.disabled = isPending;
        unsubscribeBtn.setAttribute(
            'aria-label',
            formatMessage(msg.unsubscribeAria, { title: displayTitle })
        );

        if (isPending) {
            const spinner = document.createElement('span');
            spinner.className = 'btn-spinner';
            spinner.setAttribute('aria-hidden', 'true');
            const label = document.createElement('span');
            label.textContent = msg.unsubscribingButton;
            unsubscribeBtn.append(spinner, label);
        } else {
            unsubscribeBtn.textContent = msg.unsubscribeButton;
            unsubscribeBtn.addEventListener('click', () => {
                options.onUnsubscribe(channel);
            });
        }

        tdAction.appendChild(unsubscribeBtn);
        tr.append(tdMain, createGroupsCell(channel, displayTitle), tdAction);
        return tr;
    }

    function render(): void {
        const { status } = currentState;
        const signedOut = status === 'loggedOut';
        const isLoading = status === 'loading';
        toolbar.hidden = signedOut;
        stateRefresh.hidden = signedOut;
        btnRefresh.disabled = isLoading;
        refreshIcon.classList.toggle('is-spinning', isLoading);
        stateLoading.hidden = !isLoading;

        if (status !== 'ready') {
            popover.close();
            tableWrap.hidden = true;
            countBadge.hidden = true;
            stateMessage.hidden = isLoading;

            if (status === 'loading') {
                const progress = currentState.progressCount;
                loadingLabel.textContent = progress && progress > 0
                    ? formatMessage(msg.loadingSubsProgress, { count: progress })
                    : msg.loadingSubs;
            } else if (status === 'loggedOut') {
                messageText.textContent = msg.loggedOut;
                groupButtons.clear();
                tbody.replaceChildren();
                countBadge.textContent = '';
            } else {
                messageText.textContent = currentState.message;
                stateRefresh.textContent = msg.retry;
            }
            return;
        }

        const allChannels = currentState.channels;
        const total = allChannels.length;
        const totalLabel = currentState.truncated && total > 0 ? `${total}+` : String(total);
        const trimmedQuery = search.input.value.trim();
        const selectedFilter = groupFilter;
        const selectedGroup = selectedFilter.kind === 'group'
            ? groups.find(({ id }) => id === selectedFilter.groupId) : undefined;
        const filterName = {
            all: '',
            ungrouped: msg.groupFilterUngrouped,
            grouped: msg.groupFilterGrouped,
            group: selectedGroup?.name ?? ''
        }[selectedFilter.kind];
        const byGroup = filterChannelsByGroup(allChannels, groupIndex, selectedFilter);
        const filtered = filterSubscriptionChannelsByTitle(byGroup, trimmedQuery);
        clearFilterButton.hidden = selectedFilter.kind === 'all';
        filterButton.classList.toggle('is-active', Boolean(filterName));
        filterButton.setAttribute('aria-label', filterName
            ? formatMessage(msg.groupFilterActiveAria, { name: filterName }) : msg.groupFilterAria);
        filterButton.title = filterButton.getAttribute('aria-label') ?? '';
        filterLabel.textContent = filterName
            ? formatMessage(msg.groupFilterActiveLabel, { name: filterName }) : msg.columnGroupsHeader;

        countBadge.hidden = false;
        countBadge.textContent =
            (trimmedQuery.length > 0 || selectedFilter.kind !== 'all') && total > 0
                ? formatMessage(msg.listCountFiltered, {
                      shown: filtered.length,
                      total: totalLabel
                  })
                : formatMessage(msg.subscriptionsCountTotal, {
                      total: totalLabel
                  });

        if (total === 0) {
            popover.close();
            tableWrap.hidden = true;
            stateMessage.hidden = false;
            messageText.textContent = msg.noSubscriptions;
            stateRefresh.textContent = msg.refreshSubsButton;
            return;
        }

        stateMessage.hidden = true;
        noResults.hidden = filtered.length !== 0;
        if (!filtered.length) {
            if (trimmedQuery || byGroup.length || selectedFilter.kind === 'grouped') {
                noResultsText.textContent = msg.noFilteredResults;
            } else if (selectedGroup) {
                noResultsText.textContent = formatMessage(msg.noChannelsInGroup, { name: selectedGroup.name });
            } else {
                noResultsText.textContent = msg.noUngroupedChannels;
            }
        }

        tableWrap.hidden = false;

        const pickerId = openPickerId;
        const editingCell = pickerId ? groupButtons.get(pickerId)?.parentElement : undefined;
        const hadRowFocus = editingCell?.contains(getFocusedElement(panel));
        groupButtons.clear();
        const sorted = sortSubscriptionChannels(filtered, sort.direction, locale);
        const fragment = document.createDocumentFragment();
        for (const ch of sorted) {
            fragment.appendChild(createChannelTableRow(ch));
        }
        tbody.replaceChildren(fragment);
        if (pickerId) {
            picker?.update(groups);
            if (!popover.reposition()) filterButton.focus({ preventScroll: true });
            else if (hadRowFocus) picker?.focus();
        }
    }

    panel.addEventListener('keydown', (event) => {
        if (event.key !== 'Tab' || !openPickerId || !picker) return;
        const anchor = groupButtons.get(openPickerId);
        if (!event.shiftKey && event.target === anchor) {
            event.preventDefault();
            picker.focus();
        } else if (event.shiftKey && event.target === picker.focusTarget()) {
            event.preventDefault();
            anchor?.focus();
        }
    }, true);

    clearFilterButton.addEventListener('click', () => {
        applyGroupFilter({ kind: 'all' });
        filterButton.focus({ preventScroll: true });
    });

    filterButton.addEventListener('click', () => {
        if (filterOpen) {
            popover.close('escape');
            return;
        }
        popover.close();
        filterOpen = true;
        filterMenu.update(groups, groupFilter);
        popover.open({
            getAnchor: () => filterButton,
            content: filterMenu.element,
            onClose: () => { filterOpen = false; }
        });
    });
    tableWrap.addEventListener('scroll', () => popover.close('escape'));

    btnRefresh.addEventListener('click', () => {
        options.onRefresh();
    });

    stateRefresh.addEventListener('click', () => options.onRefresh());
    queryRequired(noResults, 'button').addEventListener('click', () => {
        groupFilter = { kind: 'all' };
        search.clear();
    });

    function setState(state: ChannelsPanelViewState): void {
        currentState = state;
        render();
    }

    function setChannelPending(channelId: string, pending: boolean): void {
        const cleanId = channelId.trim();
        if (!cleanId) {
            return;
        }
        const had = pendingChannelIds.has(cleanId);
        if (pending === had) {
            return;
        }
        if (pending) {
            pendingChannelIds.add(cleanId);
        } else {
            pendingChannelIds.delete(cleanId);
        }
        if (currentState.status === 'ready') {
            render();
        }
    }

    function focusSearch(): void {
        requestAnimationFrame(() => {
            if (!panel.hidden) {
                search.input.focus();
            }
        });
    }

    render();

    return {
        element: panel,
        setState,
        setChannelPending,
        focusSearch,
        setGroups,
        closePopovers: () => popover.close()
    };
}
