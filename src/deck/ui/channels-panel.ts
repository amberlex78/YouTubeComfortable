import {
    DEFAULT_LOCALE,
    formatMessage,
    getDeckMessages,
    type SupportedLocale
} from '../../shared/i18n';
import type { ChannelGroupFilter, ChannelSortDirection, DeckChannelGroup, SubscriptionChannel } from '../../shared/types';
import {
    areChannelGroupsEqual,
    buildChannelGroupIndex,
    filterChannelsByGroup,
    filterSubscriptionChannelsByTitle,
    getCanonicalChannelId,
    resolveChannelGroupFilter,
    resolveSubscriptionChannelId,
    sortSubscriptionChannels,
    toggleChannelSortDirection
} from '../deck-store';
import { createChannelAvatarElement } from './avatar';
import { createAnchoredPopover } from './anchored-popover';
import { createChannelGroupsPicker } from './channel-groups-picker';
import { createGroupFilterMenu } from './group-filter-menu';
import { iconMarkup } from './icons';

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
      };

export interface ChannelsPanelOptions {
    locale?: SupportedLocale;
    onRefresh: () => void;
    onUnsubscribe: (channel: SubscriptionChannel) => void;
    onSetChannelGroup: (channel: SubscriptionChannel, groupId: string, member: boolean) => Promise<void>;
    onRequestCreateGroup: () => void;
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
                <div class="search-input-wrap channels-search-wrap">
                    <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <circle cx="11" cy="11" r="7"></circle>
                        <line x1="20" y1="20" x2="16.2" y2="16.2"></line>
                    </svg>
                    <input
                        type="text"
                        class="search-input"
                        id="channels-search-input"
                        placeholder="${msg.searchPlaceholder}"
                        aria-label="${msg.searchPlaceholder}"
                        autocomplete="off"
                        spellcheck="false"
                    >
                    <button type="button" class="search-clear" id="channels-clear-search" title="${msg.clearSearchAria}" aria-label="${msg.clearSearchAria}" hidden>✕</button>
                </div>

                <div class="deck-page-toolbar-meta">
                    <span class="deck-count-badge" id="deck-count-badge" hidden></span>
                    <button type="button" class="channels-refresh-btn" id="channels-refresh-btn" title="${msg.refreshSubsAria}" aria-label="${msg.refreshSubsAria}">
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
                    <button type="button" class="retry-btn" id="channels-state-action-btn" hidden>${msg.retry}</button>
                </div>

                <div class="channels-table-wrap" id="channels-table-wrap" hidden>
                    <table class="channels-table">
                        <thead>
                            <tr>
                                <th scope="col" class="channels-th-title" id="channels-th-title" aria-sort="ascending">
                                    <button type="button" class="channels-sort-btn" id="channels-sort-btn">
                                        <span>${msg.columnTitleHeader}</span>
                                        <span class="channels-sort-arrow" id="channels-sort-arrow" aria-hidden="true">↑</span>
                                    </button>
                                </th>
                                <th scope="col" class="channels-th-groups">
                                    <button type="button" class="channels-sort-btn channels-filter-btn" id="channels-group-filter" aria-haspopup="menu" aria-expanded="false" aria-label="${msg.groupFilterAria}">
                                        ${iconMarkup('filter')}<span>${msg.columnGroupsHeader}</span>
                                    </button>
                                </th>
                                <th scope="col" class="channels-th-action">
                                    <span class="sr-only">${msg.columnActionsHeader}</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody id="channels-tbody"></tbody>
                    </table>
                </div>
            </div>
        </div>
    `;

    const searchInput = queryRequired<HTMLInputElement>(panel, '#channels-search-input');
    const btnClearSearch = queryRequired<HTMLButtonElement>(panel, '#channels-clear-search');
    const countBadge = queryRequired<HTMLElement>(panel, '#deck-count-badge');
    const btnRefresh = queryRequired<HTMLButtonElement>(panel, '#channels-refresh-btn');
    const refreshIcon = queryRequired<HTMLElement>(panel, '#channels-refresh-icon');
    const stateLoading = queryRequired<HTMLElement>(panel, '#channels-state-loading');
    const loadingLabel = queryRequired<HTMLElement>(panel, '#channels-loading-label');
    const stateMessage = queryRequired<HTMLElement>(panel, '#channels-state-message');
    const messageText = queryRequired<HTMLElement>(panel, '#channels-message-text');
    const btnStateAction = queryRequired<HTMLButtonElement>(panel, '#channels-state-action-btn');
    const tableWrap = queryRequired<HTMLElement>(panel, '#channels-table-wrap');
    const thTitle = queryRequired<HTMLTableCellElement>(panel, '#channels-th-title');
    const btnSort = queryRequired<HTMLButtonElement>(panel, '#channels-sort-btn');
    const sortArrow = queryRequired<HTMLElement>(panel, '#channels-sort-arrow');
    const tbody = queryRequired<HTMLTableSectionElement>(panel, '#channels-tbody');

    const filterButton = queryRequired<HTMLButtonElement>(panel, '#channels-group-filter');
    const filterLabel = queryRequired<HTMLElement>(filterButton, 'span');
    const popover = createAnchoredPopover();
    panel.append(popover.element);
    const groupButtons = new Map<string, HTMLButtonElement>();
    let picker: ReturnType<typeof createChannelGroupsPicker> | undefined;
    let openPickerId: string | undefined;
    let filterOpen = false;
    let groups: readonly DeckChannelGroup[] = [];
    let groupIndex = buildChannelGroupIndex(groups, locale);
    let groupFilter: ChannelGroupFilter = { kind: 'all' };
    const pendingMembership = new Map<string, Map<string, { member: boolean }>>();

    const filterMenu = createGroupFilterMenu(locale, (filter) => {
        groupFilter = filter;
        popover.close('escape');
        render();
    });

    function openPicker(channel: SubscriptionChannel): void {
        const channelId = getCanonicalChannelId(channel);
        if (!channelId) return;
        if (openPickerId === channelId) {
            popover.close('escape');
            return;
        }
        popover.close();
        openPickerId = channelId;
        picker = createChannelGroupsPicker({
            locale,
            channelId,
            isPending: (groupId) => pendingMembership.get(channelId)?.get(groupId)?.member,
            onCreateGroup: options.onRequestCreateGroup,
            onSelect: (groupId, member) => {
                const changes = pendingMembership.get(channelId) ?? new Map<string, { member: boolean }>();
                const change = { member };
                changes.set(groupId, change);
                pendingMembership.set(channelId, changes);
                picker?.update(groups);
                void options.onSetChannelGroup(channel, groupId, member).finally(() => {
                    if (changes.get(groupId) !== change) return;
                    changes.delete(groupId);
                    if (!changes.size) pendingMembership.delete(channelId);
                    if (openPickerId === channelId) picker?.update(groups);
                });
            }
        });
        picker.update(groups);
        popover.open({
            getAnchor: () => groupButtons.get(channelId),
            content: picker.element,
            onClose: () => { picker = undefined; openPickerId = undefined; }
        });
    }

    function setGroups(next: readonly DeckChannelGroup[]): void {
        if (areChannelGroupsEqual(groups, next)) return;
        groups = next;
        groupIndex = buildChannelGroupIndex(groups, locale);
        groupFilter = resolveChannelGroupFilter(groupFilter, groups);
        render();
        picker?.update(groups);
        if (filterOpen) {
            filterMenu.update(groups, groupFilter);
            popover.reposition();
        }
    }

    let currentState: ChannelsPanelViewState = { status: 'loading' };
    let sortDirection: ChannelSortDirection = 'asc';
    let searchQuery = '';
    let stateActionMode: 'retry' | 'clearFilters' = 'retry';
    const pendingChannelIds = new Set<string>();

    function syncSortHeader(): void {
        thTitle.setAttribute(
            'aria-sort',
            sortDirection === 'asc' ? 'ascending' : 'descending'
        );
        sortArrow.textContent = sortDirection === 'asc' ? '↑' : '↓';
    }

    function createGroupsCell(channel: SubscriptionChannel, title: string): HTMLTableCellElement {
        const cell = document.createElement('td');
        cell.className = 'channels-td-groups';
        const content = document.createElement('div');
        content.className = 'channel-groups-cell';
        const channelId = getCanonicalChannelId(channel);
        const memberships = groupIndex.get(channelId) ?? [];
        for (const group of memberships) {
            const chip = document.createElement('span');
            chip.className = 'group-chip';
            chip.textContent = group.name;
            chip.title = group.name;
            content.append(chip);
        }
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'channel-groups-assign';
        button.disabled = !channelId;
        button.setAttribute('aria-expanded', 'false');
        const label = formatMessage(memberships.length ? msg.channelEditGroupsAria : msg.channelAssignGroupAria, { title });
        button.setAttribute('aria-label', label);
        button.title = label;
        button.innerHTML = iconMarkup(memberships.length ? 'pencil' : 'tag');
        if (!memberships.length) {
            const caption = document.createElement('span');
            caption.textContent = msg.channelAssignGroup;
            button.append(caption);
        }
        if (channelId) groupButtons.set(channelId, button);
        button.addEventListener('click', () => openPicker(channel));
        content.append(button);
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
            link.className = 'channels-name-link';
            link.href = channel.url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = displayTitle;
            link.title = displayTitle;
            titleNode = link;
        } else {
            const span = document.createElement('span');
            span.className = 'channels-name-text';
            span.textContent = displayTitle;
            span.title = displayTitle;
            titleNode = span;
        }

        identity.append(avatar, titleNode);
        tdMain.appendChild(identity);

        const tdAction = document.createElement('td');
        tdAction.className = 'channels-td-action';

        const unsubscribeBtn = document.createElement('button');
        unsubscribeBtn.type = 'button';
        unsubscribeBtn.className = 'btn-unsubscribe';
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
        const isLoading = currentState.status === 'loading';
        btnRefresh.disabled = isLoading;
        refreshIcon.classList.toggle('is-spinning', isLoading);

        if (currentState.status !== 'ready') popover.close();

        if (currentState.status === 'loading') {
            tableWrap.hidden = true;
            stateMessage.hidden = true;
            stateLoading.hidden = false;
            countBadge.hidden = true;
            const progress = currentState.progressCount;
            loadingLabel.textContent =
                typeof progress === 'number' && progress > 0
                    ? formatMessage(msg.loadingSubsProgress, { count: progress })
                    : msg.loadingSubs;
            return;
        }

        if (currentState.status === 'error') {
            stateLoading.hidden = true;
            tableWrap.hidden = true;
            countBadge.hidden = true;
            stateMessage.hidden = false;
            messageText.textContent = currentState.message;
            stateActionMode = 'retry';
            btnStateAction.textContent = msg.retry;
            btnStateAction.hidden = false;
            return;
        }

        stateLoading.hidden = true;

        const allChannels = currentState.channels;
        const total = allChannels.length;
        const totalLabel = currentState.truncated && total > 0 ? `${total}+` : String(total);
        const trimmedQuery = searchQuery.trim();
        const selectedFilter = groupFilter;
        const selectedGroup = selectedFilter.kind === 'group'
            ? groups.find(({ id }) => id === selectedFilter.groupId) : undefined;
        const filterName = selectedGroup?.name
            ?? (selectedFilter.kind === 'ungrouped' ? msg.groupFilterUngrouped : '');
        const byGroup = filterChannelsByGroup(allChannels, groupIndex, selectedFilter);
        const filtered = filterSubscriptionChannelsByTitle(byGroup, trimmedQuery);
        filterButton.classList.toggle('is-active', Boolean(filterName));
        filterButton.setAttribute('aria-label', filterName
            ? formatMessage(msg.groupFilterActiveAria, { name: filterName }) : msg.groupFilterAria);
        filterButton.title = filterButton.getAttribute('aria-label') ?? '';
        filterLabel.textContent = filterName
            ? formatMessage(msg.groupFilterActiveLabel, { name: filterName }) : msg.columnGroupsHeader;

        countBadge.hidden = false;
        countBadge.textContent =
            (trimmedQuery.length > 0 || selectedFilter.kind !== 'all') && total > 0
                ? formatMessage(msg.subscriptionsCountFiltered, {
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
            stateActionMode = 'retry';
            btnStateAction.textContent = msg.refreshSubsButton;
            btnStateAction.hidden = false;
            return;
        }

        stateMessage.hidden = filtered.length !== 0;
        if (!filtered.length) {
            if (trimmedQuery || byGroup.length) {
                messageText.textContent = msg.noFilteredResults;
            } else if (selectedGroup) {
                messageText.textContent = formatMessage(msg.noChannelsInGroup, { name: selectedGroup.name });
            } else {
                messageText.textContent = msg.noUngroupedChannels;
            }
            stateActionMode = 'clearFilters';
            btnStateAction.textContent = msg.resetFilters;
            btnStateAction.hidden = false;
        }

        tableWrap.hidden = false;
        syncSortHeader();

        const pickerId = openPickerId;
        groupButtons.clear();
        const sorted = sortSubscriptionChannels(filtered, sortDirection, locale);
        const fragment = document.createDocumentFragment();
        for (const ch of sorted) {
            fragment.appendChild(createChannelTableRow(ch));
        }
        tbody.replaceChildren(fragment);
        if (pickerId && !popover.reposition()) filterButton.focus({ preventScroll: true });
    }

    function clearSearch(): void {
        searchQuery = '';
        searchInput.value = '';
        btnClearSearch.hidden = true;
        render();
        searchInput.focus();
    }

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

    btnSort.addEventListener('click', () => {
        sortDirection = toggleChannelSortDirection(sortDirection);
        render();
    });

    btnRefresh.addEventListener('click', () => {
        options.onRefresh();
    });

    btnStateAction.addEventListener('click', () => {
        if (stateActionMode === 'clearFilters') {
            groupFilter = { kind: 'all' };
            clearSearch();
        } else {
            options.onRefresh();
        }
    });

    searchInput.addEventListener('input', () => {
        searchQuery = searchInput.value;
        btnClearSearch.hidden = searchQuery.length === 0;
        render();
    });

    // Ізолюємо ввід у полі пошуку від глобальних гарячих клавіш плеєра YouTube (/, f, k, m, пробіл)
    searchInput.addEventListener('keydown', (event: KeyboardEvent) => {
        if (event.key === 'Escape' && searchInput.value.length > 0) {
            event.preventDefault();
            event.stopPropagation();
            clearSearch();
            return;
        }
        event.stopPropagation();
    });
    searchInput.addEventListener('keyup', (event: KeyboardEvent) => {
        event.stopPropagation();
    });
    searchInput.addEventListener('keypress', (event: KeyboardEvent) => {
        event.stopPropagation();
    });

    btnClearSearch.addEventListener('click', () => {
        clearSearch();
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
                searchInput.focus();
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
