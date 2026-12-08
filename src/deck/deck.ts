import { syncGuideSections } from '../content/content-controller';
import type { SubscriptionChannel } from '../shared/types';
import { closestAny, queryAll, queryFirst, YT_SELECTORS } from '../youtube/selectors';
import {
    isYtDarkTheme,
    observeYtGuideMutations,
    observeYtTheme,
    onYtNavigation
} from '../youtube/spa';
import deckShadowStyles from './deck-shadow.css';
import { fetchSubscriptions } from './subscriptions-api';

const GUIDE_ENTRY_ID = 'yt-comfortable-guide-entry';
const MINI_GUIDE_ENTRY_ID = 'yt-comfortable-mini-guide-entry';
const PAGE_HOST_ID = 'yt-comfortable-page-host';
const DECK_HASH = '#ytc-deck';
const NAV_LABEL = 'Відеодека';
const TAB_LABEL = 'Стрічки каналів';

type NavType = 'guide' | 'mini-guide';

export interface DeckUiRefs {
    btnAddTop: HTMLButtonElement;
    btnAddCenter: HTMLButtonElement;
    btnClosePage: HTMLButtonElement;
    modalBackdrop: HTMLElement;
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

let pageHost: HTMLDivElement | null = null;
let shadowRoot: ShadowRoot | null = null;
let uiRefs: DeckUiRefs | null = null;

let isModalOpen = false;
let isLoadingSubscriptions = false;
let allChannels: SubscriptionChannel[] = [];
let searchQuery = '';
let previousScrollY = 0;
let rafPending = false;

function isPageOpen(): boolean {
    return document.documentElement.dataset.ytcDeckPage === 'open';
}

function queryShadowElement<T extends HTMLElement>(root: ShadowRoot, id: string): T {
    const el = root.getElementById(id);
    if (!el) {
        throw new Error(`Missing Shadow DOM element #${id}`);
    }
    return el as T;
}

function createNavIconElement(): HTMLSpanElement {
    const span = document.createElement('span');
    span.className = 'ytc-nav-icon';
    span.innerHTML = `
            <svg class="ytc-icon-outline" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
                <rect x="3.5" y="4" width="7.2" height="7" rx="1.5"></rect>
                <rect x="13.3" y="4" width="7.2" height="7" rx="1.5"></rect>
                <rect x="3.5" y="13.5" width="7.2" height="6.5" rx="1.5"></rect>
                <rect x="13.3" y="13.5" width="7.2" height="6.5" rx="1.5"></rect>
            </svg>
            <svg class="ytc-icon-filled" viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
                <rect x="3" y="3.5" width="8" height="7.8" rx="1.8"></rect>
                <rect x="13" y="3.5" width="8" height="7.8" rx="1.8"></rect>
                <rect x="3" y="13" width="8" height="7.5" rx="1.8"></rect>
                <rect x="13" y="13" width="8" height="7.5" rx="1.8"></rect>
            </svg>
        `;
    return span;
}

function buildNavEntry(id: string, navType: NavType): HTMLDivElement {
    const el = document.createElement('div');
    el.id = id;
    el.dataset.ytcNav = navType;
    el.dataset.active = String(isPageOpen());
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('title', NAV_LABEL);

    const icon = createNavIconElement();
    const label = document.createElement('span');
    label.className = 'ytc-nav-label';
    label.textContent = NAV_LABEL;

    el.append(icon, label);

    el.addEventListener('click', (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        openDeckPage();
    });

    el.addEventListener('keydown', (event: KeyboardEvent) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            event.stopPropagation();
            openDeckPage();
        }
    });

    return el;
}

function syncGuideEntryWidth(itemsContainer: HTMLElement, entry: HTMLElement): void {
    const sibling = queryAll(itemsContainer, YT_SELECTORS.guideEntry).find(
        (el) => el.offsetWidth > 0
    );
    if (!sibling || itemsContainer.clientWidth === 0) {
        return;
    }
    if (itemsContainer.clientWidth - sibling.offsetWidth >= 10) {
        entry.style.width = 'calc(100% - 12px)';
    } else {
        entry.style.width = '';
    }
}

function ensureSidebarEntries(): void {
    const guideItems = queryFirst(document, YT_SELECTORS.guidePrimaryItems);
    if (guideItems) {
        let guideEntry = document.getElementById(GUIDE_ENTRY_ID);
        if (!guideEntry) {
            guideEntry = buildNavEntry(GUIDE_ENTRY_ID, 'guide');
            guideItems.appendChild(guideEntry);
        } else if (guideEntry.parentElement !== guideItems) {
            guideItems.appendChild(guideEntry);
        }
        guideEntry.dataset.active = String(isPageOpen());
        syncGuideEntryWidth(guideItems, guideEntry);
    }

    const miniGuideItems = queryFirst(document, YT_SELECTORS.miniGuideItems);
    if (miniGuideItems) {
        let miniEntry = document.getElementById(MINI_GUIDE_ENTRY_ID);
        if (!miniEntry) {
            miniEntry = buildNavEntry(MINI_GUIDE_ENTRY_ID, 'mini-guide');
            miniGuideItems.appendChild(miniEntry);
        } else if (miniEntry.parentElement !== miniGuideItems) {
            miniGuideItems.appendChild(miniEntry);
        }
        miniEntry.dataset.active = String(isPageOpen());
    }

    syncGuideSections();

    if (window.location.hash === DECK_HASH && !isPageOpen()) {
        openDeckPage({ updateHistory: false });
    }
}

function updateNavActiveState(): void {
    const active = String(isPageOpen());
    const guideEntry = document.getElementById(GUIDE_ENTRY_ID);
    const miniEntry = document.getElementById(MINI_GUIDE_ENTRY_ID);
    if (guideEntry) {
        guideEntry.dataset.active = active;
    }
    if (miniEntry) {
        miniEntry.dataset.active = active;
    }
}

function syncHostTheme(isDark = isYtDarkTheme()): void {
    if (!pageHost) {
        return;
    }
    pageHost.toggleAttribute('data-dark', isDark);
}

function ensurePageHost(): boolean {
    const container = queryFirst(document, YT_SELECTORS.pageManagerContainer);

    if (!container) {
        return false;
    }

    if (!pageHost) {
        pageHost = document.createElement('div');
        pageHost.id = PAGE_HOST_ID;
        shadowRoot = pageHost.attachShadow({ mode: 'open' });

        const styleEl = document.createElement('style');
        styleEl.textContent = deckShadowStyles;

        const wrapper = document.createElement('div');
        wrapper.className = 'deck-root';
        wrapper.innerHTML = `
                <header class="deck-topbar">
                    <div class="deck-tabs" role="tablist">
                        <button type="button" class="deck-tab" role="tab" aria-selected="true">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
                                <rect x="3.5" y="4" width="7.2" height="7" rx="1.5"></rect>
                                <rect x="13.3" y="4" width="7.2" height="7" rx="1.5"></rect>
                                <rect x="3.5" y="13.5" width="7.2" height="6.5" rx="1.5"></rect>
                                <rect x="13.3" y="13.5" width="7.2" height="6.5" rx="1.5"></rect>
                            </svg>
                            <span>${TAB_LABEL}</span>
                        </button>
                    </div>
                    <div class="deck-actions">
                        <button type="button" class="btn-add" id="btn-add-top">+ Додати канал</button>
                        <button type="button" class="icon-btn" id="btn-close-page" title="Закрити" aria-label="Закрити">✕</button>
                    </div>
                </header>

                <div class="deck-body">
                    <div class="empty-state">
                        <button type="button" class="btn-add btn-add-hero" id="btn-add-center">+ Додати канал</button>
                        <p class="empty-hint">Оберіть канал, щоб бачити стрічку нових відео.</p>
                    </div>
                </div>

                <div class="modal-backdrop" id="subs-modal" hidden>
                    <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="subs-modal-title">
                        <div class="modal-header">
                            <div class="modal-title-group">
                                <h2 class="modal-title" id="subs-modal-title">Ваші підписки</h2>
                                <span class="modal-count" id="subs-count" hidden></span>
                            </div>
                            <div class="modal-header-actions">
                                <button type="button" class="icon-btn" id="btn-refresh-subs" title="Оновити список підписок" aria-label="Оновити список підписок">↻</button>
                                <button type="button" class="icon-btn" id="btn-close-modal" title="Закрити" aria-label="Закрити">✕</button>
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
                                    placeholder="Пошук за назвою каналу..."
                                    autocomplete="off"
                                    spellcheck="false"
                                >
                                <button type="button" class="search-clear" id="btn-clear-search" title="Очистити пошук" aria-label="Очистити пошук" hidden>✕</button>
                            </div>
                        </div>

                        <div class="modal-body">
                            <div class="state-box" id="state-loading" hidden>
                                <div class="spinner" aria-hidden="true"></div>
                                <div id="loading-label">Завантаження підписок...</div>
                            </div>

                            <div class="state-box" id="state-message" hidden>
                                <div id="message-text"></div>
                                <button type="button" class="retry-btn" id="btn-retry" hidden>Спробувати ще раз</button>
                            </div>

                            <ul class="channel-list" id="channel-list" hidden></ul>
                        </div>
                    </div>
                </div>
            `;

        shadowRoot.append(styleEl, wrapper);

        const refs: DeckUiRefs = {
            btnAddTop: queryShadowElement<HTMLButtonElement>(shadowRoot, 'btn-add-top'),
            btnAddCenter: queryShadowElement<HTMLButtonElement>(shadowRoot, 'btn-add-center'),
            btnClosePage: queryShadowElement<HTMLButtonElement>(shadowRoot, 'btn-close-page'),
            modalBackdrop: queryShadowElement<HTMLElement>(shadowRoot, 'subs-modal'),
            subsCount: queryShadowElement<HTMLElement>(shadowRoot, 'subs-count'),
            btnRefreshSubs: queryShadowElement<HTMLButtonElement>(shadowRoot, 'btn-refresh-subs'),
            btnCloseModal: queryShadowElement<HTMLButtonElement>(shadowRoot, 'btn-close-modal'),
            searchInput: queryShadowElement<HTMLInputElement>(shadowRoot, 'subs-search'),
            btnClearSearch: queryShadowElement<HTMLButtonElement>(shadowRoot, 'btn-clear-search'),
            stateLoading: queryShadowElement<HTMLElement>(shadowRoot, 'state-loading'),
            loadingLabel: queryShadowElement<HTMLElement>(shadowRoot, 'loading-label'),
            stateMessage: queryShadowElement<HTMLElement>(shadowRoot, 'state-message'),
            messageText: queryShadowElement<HTMLElement>(shadowRoot, 'message-text'),
            btnRetry: queryShadowElement<HTMLButtonElement>(shadowRoot, 'btn-retry'),
            channelList: queryShadowElement<HTMLUListElement>(shadowRoot, 'channel-list')
        };

        uiRefs = refs;
        bindShadowEvents(refs);
    }

    if (pageHost.parentElement !== container) {
        container.appendChild(pageHost);
    }

    syncHostTheme();
    return true;
}

function bindShadowEvents(refs: DeckUiRefs): void {
    refs.btnAddTop.addEventListener('click', () => openSubscriptionsModal());
    refs.btnAddCenter.addEventListener('click', () => openSubscriptionsModal());
    refs.btnClosePage.addEventListener('click', () => closeDeckPage({ restoreScroll: true }));

    refs.btnCloseModal.addEventListener('click', () => closeSubscriptionsModal());
    refs.modalBackdrop.addEventListener('click', (event: MouseEvent) => {
        if (event.target === refs.modalBackdrop) {
            closeSubscriptionsModal();
        }
    });

    refs.btnRefreshSubs.addEventListener('click', () => {
        void loadSubscriptions({ forceRefresh: true });
    });

    refs.btnRetry.addEventListener('click', () => {
        void loadSubscriptions({ forceRefresh: true });
    });

    refs.searchInput.addEventListener('input', () => {
        searchQuery = refs.searchInput.value;
        refs.btnClearSearch.hidden = searchQuery.length === 0;
        renderChannelsView();
    });

    // Ізолюємо ввід у полі пошуку від глобальних гарячих клавіш YouTube (/, f, k, m, пробіл тощо)
    const stopHotkeys = (event: KeyboardEvent): void => {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            closeSubscriptionsModal();
            return;
        }
        event.stopPropagation();
    };
    refs.searchInput.addEventListener('keydown', stopHotkeys);
    refs.searchInput.addEventListener('keyup', (e: KeyboardEvent) => e.stopPropagation());
    refs.searchInput.addEventListener('keypress', (e: KeyboardEvent) => e.stopPropagation());

    refs.btnClearSearch.addEventListener('click', () => {
        searchQuery = '';
        refs.searchInput.value = '';
        refs.btnClearSearch.hidden = true;
        renderChannelsView();
        refs.searchInput.focus();
    });
}

function createChannelRow(channel: SubscriptionChannel): HTMLLIElement {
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
    return li;
}

function renderChannelsView(): void {
    if (!uiRefs || isLoadingSubscriptions) {
        return;
    }

    const total = allChannels.length;
    const normalizedQuery = searchQuery.trim().toLowerCase();

    const filtered = normalizedQuery
        ? allChannels.filter((ch) => {
              const titleMatch = (ch.title || '').toLowerCase().includes(normalizedQuery);
              const handleMatch = (ch.handle || '').toLowerCase().includes(normalizedQuery);
              return titleMatch || handleMatch;
          })
        : allChannels;

    if (total > 0) {
        uiRefs.subsCount.hidden = false;
        uiRefs.subsCount.textContent = normalizedQuery
            ? `${filtered.length} з ${total}`
            : String(total);
    } else {
        uiRefs.subsCount.hidden = true;
    }

    uiRefs.stateLoading.hidden = true;

    if (filtered.length === 0) {
        uiRefs.channelList.hidden = true;
        uiRefs.stateMessage.hidden = false;
        uiRefs.btnRetry.hidden = true;
        uiRefs.messageText.textContent = normalizedQuery
            ? `За запитом «${searchQuery.trim()}» каналів не знайдено.`
            : 'Не знайдено підписок. Переконайтеся, що ви увійшли в акаунт YouTube.';
        return;
    }

    uiRefs.stateMessage.hidden = true;
    uiRefs.channelList.hidden = false;

    const fragment = document.createDocumentFragment();
    for (const ch of filtered) {
        fragment.appendChild(createChannelRow(ch));
    }
    uiRefs.channelList.replaceChildren(fragment);
}

async function loadSubscriptions({
    forceRefresh = false
}: { forceRefresh?: boolean } = {}): Promise<void> {
    if (!uiRefs) {
        return;
    }

    isLoadingSubscriptions = true;
    uiRefs.channelList.hidden = true;
    uiRefs.stateMessage.hidden = true;
    uiRefs.stateLoading.hidden = false;
    uiRefs.loadingLabel.textContent = 'Завантаження підписок...';

    try {
        const result = await fetchSubscriptions({
            forceRefresh,
            onProgress: (partialChannels) => {
                if (isLoadingSubscriptions && uiRefs) {
                    uiRefs.loadingLabel.textContent = `Завантаження підписок... (${partialChannels.length})`;
                }
            }
        });

        isLoadingSubscriptions = false;
        allChannels = Array.isArray(result.channels) ? result.channels : [];

        if (allChannels.length === 0) {
            uiRefs.stateLoading.hidden = true;
            uiRefs.channelList.hidden = true;
            uiRefs.subsCount.hidden = true;
            uiRefs.stateMessage.hidden = false;
            uiRefs.btnRetry.hidden = false;
            uiRefs.messageText.textContent = result.loggedOut
                ? 'Ви не увійшли в акаунт YouTube. Увійдіть, щоб переглянути свої підписки.'
                : 'Не знайдено підписок. Переконайтеся, що ви увійшли в акаунт YouTube.';
            return;
        }

        renderChannelsView();
    } catch {
        isLoadingSubscriptions = false;
        uiRefs.stateLoading.hidden = true;
        uiRefs.channelList.hidden = true;
        uiRefs.stateMessage.hidden = false;
        uiRefs.btnRetry.hidden = false;
        uiRefs.messageText.textContent =
            'Не вдалося завантажити список підписок. Перевірте підключення або спробуйте ще раз.';
    }
}

function openSubscriptionsModal(): void {
    if (!ensurePageHost() || !uiRefs) {
        return;
    }

    const refs = uiRefs;
    isModalOpen = true;
    refs.modalBackdrop.hidden = false;

    requestAnimationFrame(() => {
        refs.searchInput.focus();
    });

    void loadSubscriptions({ forceRefresh: false });
}

function closeSubscriptionsModal(): void {
    if (!isModalOpen || !uiRefs) {
        return;
    }
    isModalOpen = false;
    uiRefs.modalBackdrop.hidden = true;
}

function pauseActiveWatchVideoIfNeeded(): void {
    const activeVideos = queryAll<HTMLVideoElement>(document, YT_SELECTORS.activeWatchVideos);
    activeVideos.forEach((video) => {
        if (!video.paused) {
            try {
                video.pause();
            } catch {
                // Ігноруємо помилки доступу до плеєра
            }
        }
    });
}

function closeOverlayGuideIfNeeded(): void {
    const appRoot = queryFirst(document, YT_SELECTORS.appRoot);
    const guideDrawer = queryFirst(document, YT_SELECTORS.guideDrawer);
    if (
        guideDrawer &&
        guideDrawer.hasAttribute('opened') &&
        (!appRoot || !appRoot.hasAttribute('guide-persistent-and-visible'))
    ) {
        const guideButton = queryFirst(document, YT_SELECTORS.guideToggleButton);
        if (guideButton && typeof guideButton.click === 'function') {
            guideButton.click();
        }
    }
}

function openDeckPage({ updateHistory = true }: { updateHistory?: boolean } = {}): void {
    if (!ensurePageHost()) {
        return;
    }

    if (updateHistory && window.location.hash !== DECK_HASH) {
        window.history.pushState(null, '', DECK_HASH);
    }

    if (!isPageOpen()) {
        previousScrollY = window.scrollY;
        pauseActiveWatchVideoIfNeeded();
        document.documentElement.dataset.ytcDeckPage = 'open';
        window.scrollTo(0, 0);
    }

    closeOverlayGuideIfNeeded();
    updateNavActiveState();
}

function closeDeckPage({
    restoreScroll = false,
    clearHash = true
}: { restoreScroll?: boolean; clearHash?: boolean } = {}): void {
    if (!isPageOpen()) {
        return;
    }

    closeSubscriptionsModal();
    delete document.documentElement.dataset.ytcDeckPage;
    updateNavActiveState();

    if (clearHash && window.location.hash === DECK_HASH) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    if (restoreScroll) {
        window.scrollTo(0, previousScrollY);
    }
}

function scheduleSidebarCheck(): void {
    if (rafPending) {
        return;
    }
    rafPending = true;
    requestAnimationFrame(() => {
        rafPending = false;
        ensureSidebarEntries();
    });
}

function setupListeners(): void {
    const syncDeckWithHash = (): void => {
        if (window.location.hash === DECK_HASH) {
            openDeckPage({ updateHistory: false });
        } else {
            closeDeckPage({ clearHash: false });
        }
    };

    onYtNavigation({
        onNavigateStart: () => {
            closeDeckPage({ clearHash: false });
        },
        onHistoryStateChange: syncDeckWithHash,
        onNavigateFinish: () => {
            scheduleSidebarCheck();
        },
        onGuideHover: () => {
            scheduleSidebarCheck();
        }
    });

    // Закриття модального вікна по Escape
    window.addEventListener(
        'keydown',
        (event: KeyboardEvent) => {
            if (event.key === 'Escape' && isModalOpen) {
                event.preventDefault();
                event.stopPropagation();
                closeSubscriptionsModal();
            }
        },
        true
    );

    // Якщо користувач клікає на інші пункти меню або логотип YouTube (навіть коли URL вже поточний)
    document.addEventListener(
        'click',
        (event: MouseEvent) => {
            if (!event.isTrusted || !isPageOpen()) {
                return;
            }
            const target = event.target;
            if (!(target instanceof Element)) {
                return;
            }
            if (closestAny(target, YT_SELECTORS.deckIgnoreClickTargets)) {
                return;
            }
            if (closestAny(target, YT_SELECTORS.deckExitClickTargets)) {
                closeDeckPage();
            }
        },
        true
    );

    document.addEventListener(
        'submit',
        (event: SubmitEvent) => {
            if (!isPageOpen()) {
                return;
            }
            const target = event.target;
            if (target instanceof Element && closestAny(target, YT_SELECTORS.mastheadContainers)) {
                closeDeckPage();
            }
        },
        true
    );

    // Відстеження перемикання світлої / темної теми YouTube
    observeYtTheme((isDark) => {
        syncHostTheme(isDark);
    });

    // Легкий спостерігач для моменту появи/перемалювання лівого меню YouTube
    observeYtGuideMutations({
        isEntryMissing: () =>
            !document.getElementById(GUIDE_ENTRY_ID) ||
            !document.getElementById(MINI_GUIDE_ENTRY_ID),
        onShouldSync: () => {
            ensureSidebarEntries();
        },
        debounceMs: 200
    });
}

function startDeck(): void {
    ensureSidebarEntries();
    setupListeners();
    if (window.location.hash === DECK_HASH) {
        openDeckPage({ updateHistory: false });
    }
}

export function initDeck(): void {
    if (window.top !== window.self) {
        return;
    }

    const hostName = window.location.hostname;
    if (hostName !== 'www.youtube.com' && hostName !== 'youtube.com') {
        return;
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startDeck, { once: true });
    } else {
        startDeck();
    }
}
