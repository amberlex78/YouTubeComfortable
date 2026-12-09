import {
    DEFAULT_LOCALE,
    formatMessage,
    getDeckMessages,
    type SupportedLocale
} from '../../shared/i18n';
import type { SubscriptionChannel } from '../../shared/types';
import { fetchSubscriptions } from '../../youtube/subscriptions-service';
import { filterSubscriptionChannels } from '../deck-store';

export interface SubscriptionsModalOptions {
    locale?: SupportedLocale;
    onSelectChannel?: (channel: SubscriptionChannel) => void;
}

export interface SubscriptionsModal {
    readonly element: HTMLElement;
    isOpen: () => boolean;
    open: () => void;
    close: () => void;
    setLocale: (locale: SupportedLocale) => void;
}

type EmptyErrorState = 'loggedOut' | 'unrecognizedFormat' | 'noSubscriptions' | 'loadError';

interface ModalElements {
    backdrop: HTMLElement;
    modalTitle: HTMLElement;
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
    return el as T;
}

function createChannelRow(
    channel: SubscriptionChannel,
    onSelect?: (channel: SubscriptionChannel) => void
): HTMLLIElement {
    const li = document.createElement('li');
    li.className = 'channel-item';
    li.dataset.channelId = channel.channelId || channel.id;

    const avatarWrap = document.createElement('div');
    avatarWrap.className = 'avatar-wrap';

    const initial = (channel.title || '?').trim().charAt(0).toUpperCase() || '?';
    const fallbackLetter = document.createElement('span');
    fallbackLetter.textContent = initial;
    avatarWrap.appendChild(fallbackLetter);

    if (channel.avatar) {
        const img = document.createElement('img');
        img.className = 'avatar-img';
        img.src = channel.avatar;
        img.alt = '';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', () => {
            img.remove();
        });
        avatarWrap.appendChild(img);
    }

    const info = document.createElement('div');
    info.className = 'channel-info';

    const name = document.createElement('div');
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
        const sub = document.createElement('div');
        sub.className = 'channel-sub';
        sub.textContent = metaParts.join(' • ');
        info.appendChild(sub);
    }

    li.append(avatarWrap, info);

    if (onSelect) {
        li.addEventListener('click', () => {
            onSelect(channel);
        });
    }

    return li;
}

export function createSubscriptionsModal(
    options: SubscriptionsModalOptions = {}
): SubscriptionsModal {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.id = 'subs-modal';
    backdrop.hidden = true;
    backdrop.innerHTML = `
        <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="subs-modal-title">
            <div class="modal-header">
                <div class="modal-title-group">
                    <h2 class="modal-title" id="subs-modal-title"></h2>
                    <span class="modal-count" id="subs-count" hidden></span>
                </div>
                <div class="modal-header-actions">
                    <button type="button" class="icon-btn" id="btn-refresh-subs">↻</button>
                    <button type="button" class="icon-btn" id="btn-close-modal">✕</button>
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
                        autocomplete="off"
                        spellcheck="false"
                    >
                    <button type="button" class="search-clear" id="btn-clear-search" hidden>✕</button>
                </div>
            </div>

            <div class="modal-body">
                <div class="state-box" id="state-loading" hidden>
                    <div class="spinner" aria-hidden="true"></div>
                    <div id="loading-label"></div>
                </div>

                <div class="state-box" id="state-message" hidden>
                    <div id="message-text"></div>
                    <button type="button" class="retry-btn" id="btn-retry" hidden></button>
                </div>

                <ul class="channel-list" id="channel-list" hidden></ul>
            </div>
        </div>
    `;

    const els: ModalElements = {
        backdrop,
        modalTitle: queryRequired<HTMLElement>(backdrop, '#subs-modal-title'),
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

    let currentLocale: SupportedLocale = options.locale ?? DEFAULT_LOCALE;
    let modalOpen = false;
    let isLoading = false;
    let loadingProgressCount: number | null = null;
    let activeErrorState: EmptyErrorState | null = null;
    let allChannels: SubscriptionChannel[] = [];
    let isTruncated = false;
    let searchQuery = '';

    function applyStaticTranslations(): void {
        const msg = getDeckMessages(currentLocale);
        els.modalTitle.textContent = msg.modalTitle;
        els.btnRefreshSubs.title = msg.refreshSubsAria;
        els.btnRefreshSubs.setAttribute('aria-label', msg.refreshSubsAria);
        els.btnCloseModal.title = msg.close;
        els.btnCloseModal.setAttribute('aria-label', msg.close);
        els.searchInput.placeholder = msg.searchPlaceholder;
        els.btnClearSearch.title = msg.clearSearchAria;
        els.btnClearSearch.setAttribute('aria-label', msg.clearSearchAria);
        els.btnRetry.textContent = msg.retry;
    }

    function updateLoadingLabel(): void {
        const msg = getDeckMessages(currentLocale);
        els.loadingLabel.textContent =
            loadingProgressCount !== null
                ? formatMessage(msg.loadingSubsProgress, { count: loadingProgressCount })
                : msg.loadingSubs;
    }

    applyStaticTranslations();

    function renderChannelsView(): void {
        if (isLoading) {
            return;
        }

        const msg = getDeckMessages(currentLocale);
        const total = allChannels.length;
        const trimmedQuery = searchQuery.trim();
        const filtered = filterSubscriptionChannels(allChannels, trimmedQuery);

        if (total > 0) {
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

        const fragment = document.createDocumentFragment();
        for (const ch of filtered) {
            fragment.appendChild(createChannelRow(ch, options.onSelectChannel));
        }
        els.channelList.replaceChildren(fragment);
    }

    async function loadSubscriptions({
        forceRefresh = false
    }: { forceRefresh?: boolean } = {}): Promise<void> {
        isLoading = true;
        loadingProgressCount = null;
        activeErrorState = null;
        els.channelList.hidden = true;
        els.stateMessage.hidden = true;
        els.stateLoading.hidden = false;
        updateLoadingLabel();

        try {
            const result = await fetchSubscriptions({
                forceRefresh,
                onProgress: (partialChannels) => {
                    if (isLoading) {
                        loadingProgressCount = partialChannels.length;
                        updateLoadingLabel();
                    }
                }
            });

            isLoading = false;
            allChannels = Array.isArray(result.channels) ? result.channels : [];
            isTruncated = Boolean(result.truncated);

            if (allChannels.length === 0) {
                els.stateLoading.hidden = true;
                els.channelList.hidden = true;
                els.subsCount.hidden = true;
                els.stateMessage.hidden = false;
                els.btnRetry.hidden = false;

                if (result.loggedOut) {
                    activeErrorState = 'loggedOut';
                } else if (result.unrecognizedFormat) {
                    activeErrorState = 'unrecognizedFormat';
                } else {
                    activeErrorState = 'noSubscriptions';
                }
                els.messageText.textContent = getDeckMessages(currentLocale)[activeErrorState];
                return;
            }

            renderChannelsView();
        } catch {
            isLoading = false;
            activeErrorState = 'loadError';
            els.stateLoading.hidden = true;
            els.channelList.hidden = true;
            els.stateMessage.hidden = false;
            els.btnRetry.hidden = false;
            els.messageText.textContent = getDeckMessages(currentLocale).loadError;
        }
    }

    function setLocale(nextLocale: SupportedLocale): void {
        if (nextLocale === currentLocale) {
            return;
        }
        currentLocale = nextLocale;
        applyStaticTranslations();

        if (isLoading) {
            updateLoadingLabel();
        } else if (activeErrorState !== null) {
            els.messageText.textContent = getDeckMessages(currentLocale)[activeErrorState];
        } else if (allChannels.length > 0 || !els.stateMessage.hidden) {
            renderChannelsView();
        }
    }

    const handleGlobalKeydown = (event: KeyboardEvent): void => {
        if (event.key === 'Escape' && modalOpen) {
            event.preventDefault();
            event.stopPropagation();
            close();
        }
    };

    function open(): void {
        if (!modalOpen) {
            modalOpen = true;
            els.backdrop.hidden = false;
            window.addEventListener('keydown', handleGlobalKeydown, true);
        }

        requestAnimationFrame(() => {
            els.searchInput.focus();
        });

        void loadSubscriptions({ forceRefresh: false });
    }

    function close(): void {
        if (!modalOpen) {
            return;
        }
        modalOpen = false;
        els.backdrop.hidden = true;
        window.removeEventListener('keydown', handleGlobalKeydown, true);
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

    // Ізолюємо ввід у полі пошуку від глобальних гарячих клавіш YouTube (/, f, k, m, пробіл тощо)
    els.searchInput.addEventListener('keydown', (event: KeyboardEvent) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            close();
            return;
        }
        event.stopPropagation();
    });
    els.searchInput.addEventListener('keyup', (event: KeyboardEvent) => event.stopPropagation());
    els.searchInput.addEventListener('keypress', (event: KeyboardEvent) => event.stopPropagation());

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
        close,
        setLocale
    };
}
