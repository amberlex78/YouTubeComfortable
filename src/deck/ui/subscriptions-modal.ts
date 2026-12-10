import {
    DEFAULT_LOCALE,
    formatMessage,
    getDeckMessages,
    type SupportedLocale
} from '../../shared/i18n';
import type {
    DeckChannelGroup,
    FetchSubscriptionsOptions,
    FetchSubscriptionsResult,
    SubscriptionChannel
} from '../../shared/types';
import {
    filterSubscriptionChannels,
    getCanonicalChannelId,
    resolveSubscriptionChannelId
} from '../deck-store';
import { createChannelAvatarElement } from './avatar';
import { holdModalFocus, isolateKeyEvents } from './modal-focus';

type SubscriptionsModalRequest = { mode: 'addColumn' } | { mode: 'groupMembers'; group: DeckChannelGroup };

export interface SubscriptionsModalOptions {
    locale?: SupportedLocale;
    loadSubscriptions: (options?: FetchSubscriptionsOptions) => Promise<FetchSubscriptionsResult>;
    onSelectChannel: (channel: SubscriptionChannel) => void;
    onToggleGroupChannel: (groupId: string, channel: SubscriptionChannel, selected: boolean) => Promise<void>;
}

export interface SubscriptionsModal {
    readonly element: HTMLElement;
    isOpen: () => boolean;
    open: (request: SubscriptionsModalRequest) => void;
    syncGroups: (groups: readonly DeckChannelGroup[]) => boolean;
    close: () => void;
}

interface ModalElements {
    backdrop: HTMLElement;
    subsCount: HTMLElement;
    btnRefreshSubs: HTMLButtonElement;
    btnCloseModal: HTMLButtonElement;
    searchInput: HTMLInputElement;
    btnClearSearch: HTMLButtonElement;
    stateLoading: HTMLElement;
    loadingLabel: HTMLElement;
    stateMessage: HTMLElement;
    messageText: HTMLElement;
    btnRetry: HTMLButtonElement;
    channelList: HTMLUListElement;
}

function queryRequired<T extends HTMLElement>(root: ParentNode, selector: string): T {
    const el = root.querySelector<T>(selector);
    if (!el) {
        throw new Error(`Missing modal element: ${selector}`);
    }
    return el;
}

function createChannelRow(
    channel: SubscriptionChannel,
    onSelect: (channel: SubscriptionChannel) => void,
    checkbox?: HTMLInputElement
): HTMLLIElement {
    const li = document.createElement('li');
    li.className = 'channel-list-row';
    const row = document.createElement(checkbox ? 'label' : 'button');
    if (row instanceof HTMLButtonElement) row.type = 'button';
    row.className = 'channel-item';
    li.dataset.channelId = resolveSubscriptionChannelId(channel);

    const avatarWrap = createChannelAvatarElement(channel.title, channel.avatar);

    const info = document.createElement('span');
    info.className = 'channel-info';

    const name = document.createElement('span');
    name.className = 'channel-name';
    name.textContent = channel.title;
    info.appendChild(name);

    const metaParts: string[] = [];
    if (channel.handle) {
        metaParts.push(channel.handle);
    }
    if (channel.subscribers) {
        metaParts.push(channel.subscribers);
    }
    if (metaParts.length > 0) {
        const sub = document.createElement('span');
        sub.className = 'channel-sub';
        sub.textContent = metaParts.join(' • ');
        info.appendChild(sub);
    }

    if (checkbox) {
        row.classList.add('is-selectable');
        row.append(checkbox);
    } else {
        row.addEventListener('click', () => onSelect(channel));
    }
    row.append(avatarWrap, info);
    li.append(row);
    return li;
}

export function createSubscriptionsModal(
    options: SubscriptionsModalOptions
): SubscriptionsModal {
    const msg = getDeckMessages(options.locale ?? DEFAULT_LOCALE);

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.id = 'subs-modal';
    backdrop.hidden = true;
    backdrop.innerHTML = `
        <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="subs-modal-title">
            <div class="modal-header">
                <div class="modal-title-group">
                    <h2 class="modal-title" id="subs-modal-title">${msg.modalTitle}</h2>
                    <span class="modal-count" id="subs-count" hidden></span>
                </div>
                <div class="modal-header-actions">
                    <button type="button" class="icon-btn" id="btn-refresh-subs" title="${msg.refreshSubsAria}" aria-label="${msg.refreshSubsAria}">↻</button>
                    <button type="button" class="icon-btn" id="btn-close-modal" title="${msg.close}" aria-label="${msg.close}">✕</button>
                </div>
            </div>

            <div class="modal-search-bar">
                <div class="search-input-wrap">
                    <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <circle cx="11" cy="11" r="7"></circle>
                        <line x1="20" y1="20" x2="16.2" y2="16.2"></line>
                    </svg>
                    <input
                        type="text"
                        class="search-input"
                        id="subs-search"
                        placeholder="${msg.searchPlaceholder}"
                        autocomplete="off"
                        spellcheck="false"
                    >
                    <button type="button" class="search-clear" id="btn-clear-search" title="${msg.clearSearchAria}" aria-label="${msg.clearSearchAria}" hidden>✕</button>
                </div>
            </div>

            <div class="modal-body">
                <div class="state-box" id="state-loading" hidden>
                    <div class="spinner" aria-hidden="true"></div>
                    <div id="loading-label">${msg.loadingSubs}</div>
                </div>

                <div class="state-box" id="state-message" hidden>
                    <div id="message-text"></div>
                    <button type="button" class="retry-btn" id="btn-retry" hidden>${msg.retry}</button>
                </div>

                <ul class="channel-list" id="channel-list" hidden></ul>
            </div>
        </div>
    `;

    const els: ModalElements = {
        backdrop,
        subsCount: queryRequired<HTMLElement>(backdrop, '#subs-count'),
        btnRefreshSubs: queryRequired<HTMLButtonElement>(backdrop, '#btn-refresh-subs'),
        btnCloseModal: queryRequired<HTMLButtonElement>(backdrop, '#btn-close-modal'),
        searchInput: queryRequired<HTMLInputElement>(backdrop, '#subs-search'),
        btnClearSearch: queryRequired<HTMLButtonElement>(backdrop, '#btn-clear-search'),
        stateLoading: queryRequired<HTMLElement>(backdrop, '#state-loading'),
        loadingLabel: queryRequired<HTMLElement>(backdrop, '#loading-label'),
        stateMessage: queryRequired<HTMLElement>(backdrop, '#state-message'),
        messageText: queryRequired<HTMLElement>(backdrop, '#message-text'),
        btnRetry: queryRequired<HTMLButtonElement>(backdrop, '#btn-retry'),
        channelList: queryRequired<HTMLUListElement>(backdrop, '#channel-list')
    };

    let modalOpen = false;
    let isLoading = false;
    let allChannels: SubscriptionChannel[] = [];
    let isTruncated = false;
    let searchQuery = '';
    let group: DeckChannelGroup | undefined;
    let releaseFocus: (() => void) | undefined;
    let loadToken = 0;
    let selected = new Set<string>();
    const title = queryRequired<HTMLElement>(backdrop, '#subs-modal-title');
    const checkboxes = new Map<string, HTMLInputElement>();
    const pending = new Map<string, { checked: boolean }>();

    function syncSelection(): void {
        if (!group) return;
        selected = new Set(group.channelIds);
        for (const [id, change] of pending) {
            if (change.checked) selected.add(id);
            else selected.delete(id);
        }
        title.textContent = group.name;
        title.title = group.name;
        els.subsCount.hidden = false;
        els.subsCount.textContent = formatMessage(msg.groupSelectedCount, { count: selected.size });
        for (const [id, checkbox] of checkboxes) {
            checkbox.checked = selected.has(id);
            checkbox.parentElement?.classList.toggle('is-selected', checkbox.checked);
        }
    }

    function makeCheckbox(channel: SubscriptionChannel, groupId: string): HTMLInputElement {
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        const id = getCanonicalChannelId(channel);
        checkbox.disabled = !id;
        if (id) checkboxes.set(id, checkbox);
        checkbox.addEventListener('change', () => {
            const change = { checked: checkbox.checked };
            pending.set(id, change);
            syncSelection();
            void options.onToggleGroupChannel(groupId, channel, change.checked).finally(() => {
                if (pending.get(id) !== change) return;
                pending.delete(id);
                syncSelection();
            });
        });
        return checkbox;
    }

    function syncGroups(groups: readonly DeckChannelGroup[]): boolean {
        if (!group) return false;
        const updated = groups.find(({ id }) => id === group?.id);
        if (!updated) {
            close();
            return true;
        }
        group = updated;
        syncSelection();
        return false;
    }

    function renderChannelsView(): void {
        if (isLoading) {
            return;
        }

        const total = allChannels.length;
        const trimmedQuery = searchQuery.trim();
        const filtered = filterSubscriptionChannels(allChannels, trimmedQuery);

        if (group) {
            syncSelection();
        } else if (total > 0) {
            const totalLabel = isTruncated ? `${total}+` : String(total);
            els.subsCount.hidden = false;
            els.subsCount.textContent = trimmedQuery
                ? formatMessage(msg.countFiltered, {
                      shown: filtered.length,
                      total: totalLabel
                  })
                : totalLabel;
        } else {
            els.subsCount.hidden = true;
        }

        els.stateLoading.hidden = true;

        if (filtered.length === 0) {
            els.channelList.hidden = true;
            els.stateMessage.hidden = false;
            els.btnRetry.hidden = true;
            els.messageText.textContent = trimmedQuery
                ? formatMessage(msg.noSearchResults, { query: trimmedQuery })
                : msg.noSubscriptions;
            return;
        }

        els.stateMessage.hidden = true;
        els.channelList.hidden = false;

        checkboxes.clear();
        const fragment = document.createDocumentFragment();
        for (const ch of filtered) {
            const checkbox = group ? makeCheckbox(ch, group.id) : undefined;
            fragment.appendChild(createChannelRow(ch, options.onSelectChannel, checkbox));
        }
        els.channelList.replaceChildren(fragment);
        syncSelection();
    }

    async function loadSubscriptions({
        forceRefresh = false
    }: { forceRefresh?: boolean } = {}): Promise<void> {
        const token = ++loadToken;
        isLoading = true;
        els.channelList.hidden = true;
        els.stateMessage.hidden = true;
        els.stateLoading.hidden = false;
        els.loadingLabel.textContent = msg.loadingSubs;

        try {
            const result = await options.loadSubscriptions({
                forceRefresh,
                onProgress: (partialChannels) => {
                    if (token === loadToken) {
                        els.loadingLabel.textContent = formatMessage(msg.loadingSubsProgress, {
                            count: partialChannels.length
                        });
                    }
                }
            });

            if (token !== loadToken) return;
            isLoading = false;
            allChannels = Array.isArray(result.channels) ? result.channels : [];
            isTruncated = Boolean(result.truncated);

            if (allChannels.length === 0) {
                els.stateLoading.hidden = true;
                els.channelList.hidden = true;
                els.subsCount.hidden = !group;
                els.stateMessage.hidden = false;
                els.btnRetry.hidden = false;

                if (result.loggedOut) {
                    els.messageText.textContent = msg.loggedOut;
                } else if (result.unrecognizedFormat) {
                    els.messageText.textContent = msg.unrecognizedFormat;
                } else {
                    els.messageText.textContent = msg.noSubscriptions;
                }
                return;
            }

            renderChannelsView();
        } catch {
            if (token !== loadToken) return;
            isLoading = false;
            els.stateLoading.hidden = true;
            els.channelList.hidden = true;
            els.stateMessage.hidden = false;
            els.btnRetry.hidden = false;
            els.messageText.textContent = msg.loadError;
        }
    }

    const handleGlobalKeydown = (event: KeyboardEvent): void => {
        if (event.key === 'Escape' && modalOpen) {
            event.preventDefault();
            event.stopPropagation();
            close();
        }
    };

    function open(request: SubscriptionsModalRequest): void {
        if (modalOpen) close();
        modalOpen = true;
        group = request.mode === 'groupMembers' ? request.group : undefined;
        title.textContent = msg.modalTitle;
        title.removeAttribute('title');
        els.subsCount.hidden = true;
        syncSelection();

        searchQuery = '';
        els.searchInput.value = '';
        els.btnClearSearch.hidden = true;
        els.backdrop.hidden = false;
        releaseFocus = holdModalFocus(backdrop);
        window.addEventListener('keydown', handleGlobalKeydown, true);
        els.searchInput.focus();
        void loadSubscriptions();
    }

    function close(): void {
        if (!modalOpen) {
            return;
        }
        modalOpen = false;
        loadToken++;
        group = undefined;
        pending.clear();
        checkboxes.clear();
        els.backdrop.hidden = true;
        window.removeEventListener('keydown', handleGlobalKeydown, true);
        releaseFocus?.();
        releaseFocus = undefined;
    }

    els.btnCloseModal.addEventListener('click', () => close());
    els.backdrop.addEventListener('click', (event: MouseEvent) => {
        if (event.target === els.backdrop) {
            close();
        }
    });

    els.btnRefreshSubs.addEventListener('click', () => {
        void loadSubscriptions({ forceRefresh: true });
    });

    els.btnRetry.addEventListener('click', () => {
        void loadSubscriptions({ forceRefresh: true });
    });

    els.searchInput.addEventListener('input', () => {
        searchQuery = els.searchInput.value;
        els.btnClearSearch.hidden = searchQuery.length === 0;
        renderChannelsView();
    });

    isolateKeyEvents(backdrop);

    els.btnClearSearch.addEventListener('click', () => {
        searchQuery = '';
        els.searchInput.value = '';
        els.btnClearSearch.hidden = true;
        renderChannelsView();
        els.searchInput.focus();
    });

    return {
        element: backdrop,
        isOpen: () => modalOpen,
        open,
        syncGroups,
        close
    };
}
