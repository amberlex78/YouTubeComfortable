import {
    DEFAULT_LOCALE,
    formatMessage,
    getDeckMessages,
    type SupportedLocale
} from '../../shared/i18n';
import type { ChannelSortDirection, SubscriptionChannel } from '../../shared/types';
import {
    filterSubscriptionChannelsByTitle,
    resolveSubscriptionChannelId,
    sortSubscriptionChannels,
    toggleChannelSortDirection
} from '../deck-store';
import { createChannelAvatarElement } from './avatar';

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
}

export interface ChannelsPanel {
    readonly element: HTMLElement;
    setState: (state: ChannelsPanelViewState) => void;
    setChannelPending: (channelId: string, pending: boolean) => void;
    focusSearch: () => void;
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
    panel.className = 'channels-panel';
    panel.id = 'panel-channels';
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', 'tab-channels');
    panel.hidden = true;

    panel.innerHTML = `
        <div class="channels-container">
            <div class="channels-toolbar">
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

                <div class="channels-toolbar-meta">
                    <span class="channels-count-badge" id="channels-count-badge" hidden></span>
                    <button type="button" class="channels-refresh-btn" id="channels-refresh-btn" title="${msg.refreshSubsAria}" aria-label="${msg.refreshSubsAria}">
                        <span class="channels-refresh-icon" id="channels-refresh-icon" aria-hidden="true">↻</span>
                        <span>${msg.refreshSubsButton}</span>
                    </button>
                </div>
            </div>

            <div class="channels-card">
                <div class="state-box channels-state-box" id="channels-state-loading" hidden>
                    <div class="spinner" aria-hidden="true"></div>
                    <div id="channels-loading-label">${msg.loadingSubs}</div>
                </div>

                <div class="state-box channels-state-box" id="channels-state-message" hidden>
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
    const countBadge = queryRequired<HTMLElement>(panel, '#channels-count-badge');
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

    let currentState: ChannelsPanelViewState = { status: 'loading' };
    let sortDirection: ChannelSortDirection = 'asc';
    let searchQuery = '';
    let stateActionMode: 'retry' | 'clearSearch' = 'retry';
    const pendingChannelIds = new Set<string>();

    function syncSortHeader(): void {
        thTitle.setAttribute(
            'aria-sort',
            sortDirection === 'asc' ? 'ascending' : 'descending'
        );
        sortArrow.textContent = sortDirection === 'asc' ? '↑' : '↓';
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
        tr.append(tdMain, tdAction);
        return tr;
    }

    function render(): void {
        const isLoading = currentState.status === 'loading';
        btnRefresh.disabled = isLoading;
        refreshIcon.classList.toggle('is-spinning', isLoading);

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
        const filtered = filterSubscriptionChannelsByTitle(allChannels, trimmedQuery);

        countBadge.hidden = false;
        countBadge.textContent =
            trimmedQuery.length > 0 && total > 0
                ? formatMessage(msg.subscriptionsCountFiltered, {
                      shown: filtered.length,
                      total: totalLabel
                  })
                : formatMessage(msg.subscriptionsCountTotal, {
                      total: totalLabel
                  });

        if (total === 0) {
            tableWrap.hidden = true;
            stateMessage.hidden = false;
            messageText.textContent = msg.noSubscriptions;
            stateActionMode = 'retry';
            btnStateAction.textContent = msg.refreshSubsButton;
            btnStateAction.hidden = false;
            return;
        }

        if (filtered.length === 0) {
            tableWrap.hidden = true;
            stateMessage.hidden = false;
            messageText.textContent = formatMessage(msg.noSearchResults, {
                query: trimmedQuery
            });
            stateActionMode = 'clearSearch';
            btnStateAction.textContent = msg.clearSearchAria;
            btnStateAction.hidden = false;
            return;
        }

        stateMessage.hidden = true;
        tableWrap.hidden = false;
        syncSortHeader();

        const sorted = sortSubscriptionChannels(filtered, sortDirection, locale);
        const fragment = document.createDocumentFragment();
        for (const ch of sorted) {
            fragment.appendChild(createChannelTableRow(ch));
        }
        tbody.replaceChildren(fragment);
    }

    function clearSearch(): void {
        searchQuery = '';
        searchInput.value = '';
        btnClearSearch.hidden = true;
        render();
        searchInput.focus();
    }

    btnSort.addEventListener('click', () => {
        sortDirection = toggleChannelSortDirection(sortDirection);
        render();
    });

    btnRefresh.addEventListener('click', () => {
        options.onRefresh();
    });

    btnStateAction.addEventListener('click', () => {
        if (stateActionMode === 'clearSearch') {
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
        focusSearch
    };
}
