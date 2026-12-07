(() => {
    if (window.top !== window.self) {
        return;
    }

    const hostName = window.location.hostname;
    if (hostName !== 'www.youtube.com' && hostName !== 'youtube.com') {
        return;
    }

    const GUIDE_ENTRY_ID = 'yt-comfortable-guide-entry';
    const MINI_GUIDE_ENTRY_ID = 'yt-comfortable-mini-guide-entry';
    const PAGE_HOST_ID = 'yt-comfortable-page-host';
    const NAV_LABEL = 'Мої канали';

    let pageHost = null;
    let shadowRoot = null;
    let uiRefs = null;

    let isModalOpen = false;
    let isLoadingSubscriptions = false;
    let allChannels = [];
    let searchQuery = '';
    let previousScrollY = 0;
    let rafPending = false;
    let observerTimer = null;

    function isPageOpen() {
        return document.documentElement.dataset.ytHelperPage === 'open';
    }

    function createNavIconElement() {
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

    function buildNavEntry(id, navType) {
        const el = document.createElement('div');
        el.id = id;
        el.dataset.ytHelperNav = navType;
        el.dataset.active = String(isPageOpen());
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.setAttribute('title', NAV_LABEL);

        const icon = createNavIconElement();
        const label = document.createElement('span');
        label.className = 'ytc-nav-label';
        label.textContent = NAV_LABEL;

        el.append(icon, label);

        el.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            openDeckPage();
        });

        el.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                event.stopPropagation();
                openDeckPage();
            }
        });

        return el;
    }

    function syncGuideEntryWidth(itemsContainer, entry) {
        const sibling = itemsContainer.querySelector('ytd-guide-entry-renderer');
        if (!sibling || itemsContainer.clientWidth === 0 || sibling.offsetWidth === 0) {
            return;
        }
        if (itemsContainer.clientWidth - sibling.offsetWidth >= 10) {
            entry.style.width = 'calc(100% - 12px)';
        } else {
            entry.style.width = '';
        }
    }

    function ensureSidebarEntries() {
        const guideItems = document.querySelector(
            'ytd-guide-renderer ytd-guide-section-renderer #items'
        );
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

        const miniGuideItems = document.querySelector('ytd-mini-guide-renderer #items');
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

        if (typeof window.YTComfortableSyncGuideSections === 'function') {
            window.YTComfortableSyncGuideSections();
        }
    }

    function updateNavActiveState() {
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

    function syncHostTheme() {
        if (!pageHost) {
            return;
        }
        const isDark = document.documentElement.hasAttribute('dark');
        pageHost.toggleAttribute('data-dark', isDark);
    }

    function getShadowStyles() {
        return `
            :host {
                --ytc-bg: var(--yt-spec-base-background, #ffffff);
                --ytc-surface: #ffffff;
                --ytc-surface-elevated: #ffffff;
                --ytc-border: rgba(0, 0, 0, 0.12);
                --ytc-text: var(--yt-spec-text-primary, #0f0f0f);
                --ytc-text-muted: var(--yt-spec-text-secondary, #606060);
                --ytc-hover: rgba(0, 0, 0, 0.05);
                --ytc-accent: #1a73e8;
                --ytc-accent-hover: #1557b0;
                --ytc-accent-soft: rgba(26, 115, 232, 0.1);
                --ytc-input-bg: #f4f6f8;
                --ytc-backdrop: rgba(0, 0, 0, 0.52);

                display: block;
                font-family: "Roboto", system-ui, -apple-system, sans-serif;
                color: var(--ytc-text);
                background: var(--ytc-bg);
            }

            :host([data-dark]) {
                --ytc-bg: var(--yt-spec-base-background, #0f0f0f);
                --ytc-surface: #181818;
                --ytc-surface-elevated: #212121;
                --ytc-border: rgba(255, 255, 255, 0.14);
                --ytc-text: var(--yt-spec-text-primary, #f1f1f1);
                --ytc-text-muted: var(--yt-spec-text-secondary, #aaaaaa);
                --ytc-hover: rgba(255, 255, 255, 0.08);
                --ytc-accent: #3ea6ff;
                --ytc-accent-hover: #65b8ff;
                --ytc-accent-soft: rgba(62, 166, 255, 0.14);
                --ytc-input-bg: #121212;
                --ytc-backdrop: rgba(0, 0, 0, 0.68);
            }

            * {
                box-sizing: border-box;
            }

            .deck-root {
                display: flex;
                flex-direction: column;
                min-height: calc(100vh - var(--ytd-masthead-height, 56px));
                background: var(--ytc-bg);
                color: var(--ytc-text);
            }

            .deck-topbar {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 16px;
                padding: 0 24px;
                min-height: 52px;
                border-bottom: 1px solid var(--ytc-border);
                background: var(--ytc-bg);
            }

            .deck-tabs {
                display: flex;
                align-items: stretch;
                align-self: stretch;
                gap: 8px;
            }

            .deck-tab {
                display: inline-flex;
                align-items: center;
                gap: 8px;
                padding: 0 6px;
                margin-bottom: -1px;
                border: none;
                border-bottom: 2px solid var(--ytc-accent);
                background: transparent;
                color: var(--ytc-accent);
                font-family: inherit;
                font-size: 14px;
                font-weight: 500;
                cursor: default;
            }

            .deck-tab svg {
                width: 18px;
                height: 18px;
                flex-shrink: 0;
            }

            .deck-actions {
                display: flex;
                align-items: center;
                gap: 10px;
            }

            .btn-add {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                padding: 8px 16px;
                border-radius: 18px;
                border: 1px solid var(--ytc-accent);
                background: var(--ytc-accent-soft);
                color: var(--ytc-accent);
                font-family: inherit;
                font-size: 13.5px;
                font-weight: 500;
                line-height: 1.2;
                cursor: pointer;
                transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
            }

            .btn-add:hover {
                background: var(--ytc-accent);
                color: #ffffff;
            }

            :host([data-dark]) .btn-add:hover {
                color: #0f0f0f;
            }

            .btn-add:active {
                transform: scale(0.98);
            }

            .btn-add-hero {
                padding: 11px 22px;
                border-radius: 22px;
                font-size: 14.5px;
            }

            .icon-btn {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                width: 36px;
                height: 36px;
                border-radius: 50%;
                border: none;
                background: transparent;
                color: var(--ytc-text-muted);
                font-size: 18px;
                line-height: 1;
                cursor: pointer;
                transition: background-color 0.15s ease, color 0.15s ease;
            }

            .icon-btn:hover {
                background: var(--ytc-hover);
                color: var(--ytc-text);
            }

            .deck-body {
                flex: 1;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 32px 24px;
            }

            .empty-state {
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 12px;
                text-align: center;
            }

            /* === Модальне вікно підписок === */
            .modal-backdrop {
                position: fixed;
                inset: 0;
                z-index: 2210;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 20px;
                background: var(--ytc-backdrop);
            }

            .modal-backdrop[hidden] {
                display: none;
            }

            .modal-card {
                display: flex;
                flex-direction: column;
                width: 100%;
                max-width: 500px;
                max-height: min(78vh, 660px);
                border-radius: 16px;
                border: 1px solid var(--ytc-border);
                background: var(--ytc-surface-elevated);
                color: var(--ytc-text);
                box-shadow: 0 18px 48px rgba(0, 0, 0, 0.32);
                overflow: hidden;
            }

            .modal-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                padding: 14px 16px 14px 20px;
                border-bottom: 1px solid var(--ytc-border);
            }

            .modal-title-group {
                display: flex;
                align-items: center;
                gap: 8px;
                min-width: 0;
            }

            .modal-title {
                margin: 0;
                font-size: 16px;
                font-weight: 500;
                white-space: nowrap;
            }

            .modal-count {
                display: inline-flex;
                align-items: center;
                padding: 2px 8px;
                border-radius: 999px;
                background: var(--ytc-hover);
                color: var(--ytc-text-muted);
                font-size: 12px;
                font-weight: 500;
            }

            .modal-count[hidden] {
                display: none;
            }

            .modal-header-actions {
                display: flex;
                align-items: center;
                gap: 4px;
            }

            .modal-search-bar {
                position: relative;
                padding: 12px 16px;
                border-bottom: 1px solid var(--ytc-border);
            }

            .search-input-wrap {
                position: relative;
                display: flex;
                align-items: center;
            }

            .search-icon {
                position: absolute;
                left: 12px;
                width: 16px;
                height: 16px;
                color: var(--ytc-text-muted);
                pointer-events: none;
            }

            .search-input {
                width: 100%;
                height: 38px;
                padding: 0 34px 0 36px;
                border-radius: 10px;
                border: 1px solid var(--ytc-border);
                background: var(--ytc-input-bg);
                color: var(--ytc-text);
                font-family: inherit;
                font-size: 13.5px;
                outline: none;
                transition: border-color 0.15s ease;
            }

            .search-input::placeholder {
                color: var(--ytc-text-muted);
            }

            .search-input:focus {
                border-color: var(--ytc-accent);
            }

            .search-clear {
                position: absolute;
                right: 6px;
                width: 26px;
                height: 26px;
                border: none;
                border-radius: 50%;
                background: transparent;
                color: var(--ytc-text-muted);
                font-size: 14px;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
            }

            .search-clear[hidden] {
                display: none;
            }

            .search-clear:hover {
                background: var(--ytc-hover);
                color: var(--ytc-text);
            }

            .modal-body {
                flex: 1;
                overflow-y: auto;
                min-height: 220px;
            }

            .state-box {
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 12px;
                padding: 40px 24px;
                text-align: center;
                color: var(--ytc-text-muted);
                font-size: 13.5px;
                line-height: 1.45;
            }

            .state-box[hidden] {
                display: none;
            }

            .spinner {
                width: 28px;
                height: 28px;
                border-radius: 50%;
                border: 2.5px solid var(--ytc-border);
                border-top-color: var(--ytc-accent);
                animation: ytc-spin 0.75s linear infinite;
            }

            @keyframes ytc-spin {
                to {
                    transform: rotate(360deg);
                }
            }

            .retry-btn {
                padding: 7px 14px;
                border-radius: 16px;
                border: 1px solid var(--ytc-border);
                background: transparent;
                color: var(--ytc-text);
                font-family: inherit;
                font-size: 13px;
                cursor: pointer;
                transition: background-color 0.15s ease;
            }

            .retry-btn:hover {
                background: var(--ytc-hover);
            }

            .channel-list {
                list-style: none;
                margin: 0;
                padding: 6px 8px;
            }

            .channel-list[hidden] {
                display: none;
            }

            .channel-item {
                display: flex;
                align-items: center;
                gap: 12px;
                padding: 8px 10px;
                border-radius: 10px;
                cursor: pointer;
                transition: background-color 0.12s ease;
            }

            .channel-item:hover {
                background: var(--ytc-hover);
            }

            .avatar-wrap {
                position: relative;
                width: 38px;
                height: 38px;
                border-radius: 50%;
                background: var(--ytc-accent-soft);
                color: var(--ytc-accent);
                display: inline-flex;
                align-items: center;
                justify-content: center;
                font-size: 15px;
                font-weight: 600;
                flex-shrink: 0;
                overflow: hidden;
            }

            .avatar-img {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                object-fit: cover;
                border-radius: 50%;
            }

            .channel-info {
                flex: 1;
                min-width: 0;
                display: flex;
                flex-direction: column;
                gap: 2px;
            }

            .channel-name {
                font-size: 14px;
                font-weight: 500;
                color: var(--ytc-text);
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            .channel-sub {
                font-size: 12px;
                color: var(--ytc-text-muted);
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
        `;
    }

    function ensurePageHost() {
        const container =
            document.querySelector('ytd-page-manager#page-manager') ||
            document.querySelector('#content');

        if (!container) {
            return false;
        }

        if (!pageHost) {
            pageHost = document.createElement('div');
            pageHost.id = PAGE_HOST_ID;
            shadowRoot = pageHost.attachShadow({ mode: 'open' });

            const styleEl = document.createElement('style');
            styleEl.textContent = getShadowStyles();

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
                            <span>${NAV_LABEL}</span>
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

            uiRefs = {
                btnAddTop: shadowRoot.getElementById('btn-add-top'),
                btnAddCenter: shadowRoot.getElementById('btn-add-center'),
                btnClosePage: shadowRoot.getElementById('btn-close-page'),
                modalBackdrop: shadowRoot.getElementById('subs-modal'),
                subsCount: shadowRoot.getElementById('subs-count'),
                btnRefreshSubs: shadowRoot.getElementById('btn-refresh-subs'),
                btnCloseModal: shadowRoot.getElementById('btn-close-modal'),
                searchInput: shadowRoot.getElementById('subs-search'),
                btnClearSearch: shadowRoot.getElementById('btn-clear-search'),
                stateLoading: shadowRoot.getElementById('state-loading'),
                loadingLabel: shadowRoot.getElementById('loading-label'),
                stateMessage: shadowRoot.getElementById('state-message'),
                messageText: shadowRoot.getElementById('message-text'),
                btnRetry: shadowRoot.getElementById('btn-retry'),
                channelList: shadowRoot.getElementById('channel-list')
            };

            bindShadowEvents();
        }

        if (pageHost.parentElement !== container) {
            container.appendChild(pageHost);
        }

        syncHostTheme();
        return true;
    }

    function bindShadowEvents() {
        uiRefs.btnAddTop.addEventListener('click', () => openSubscriptionsModal());
        uiRefs.btnAddCenter.addEventListener('click', () => openSubscriptionsModal());
        uiRefs.btnClosePage.addEventListener('click', () => closeDeckPage({ restoreScroll: true }));

        uiRefs.btnCloseModal.addEventListener('click', () => closeSubscriptionsModal());
        uiRefs.modalBackdrop.addEventListener('click', (event) => {
            if (event.target === uiRefs.modalBackdrop) {
                closeSubscriptionsModal();
            }
        });

        uiRefs.btnRefreshSubs.addEventListener('click', () => {
            loadSubscriptions({ forceRefresh: true });
        });

        uiRefs.btnRetry.addEventListener('click', () => {
            loadSubscriptions({ forceRefresh: true });
        });

        uiRefs.searchInput.addEventListener('input', () => {
            searchQuery = uiRefs.searchInput.value;
            uiRefs.btnClearSearch.hidden = searchQuery.length === 0;
            renderChannelsView();
        });

        // Ізолюємо ввід у полі пошуку від глобальних гарячих клавіш YouTube (/, f, k, m, пробіл тощо)
        const stopHotkeys = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                closeSubscriptionsModal();
                return;
            }
            event.stopPropagation();
        };
        uiRefs.searchInput.addEventListener('keydown', stopHotkeys);
        uiRefs.searchInput.addEventListener('keyup', (e) => e.stopPropagation());
        uiRefs.searchInput.addEventListener('keypress', (e) => e.stopPropagation());

        uiRefs.btnClearSearch.addEventListener('click', () => {
            searchQuery = '';
            uiRefs.searchInput.value = '';
            uiRefs.btnClearSearch.hidden = true;
            renderChannelsView();
            uiRefs.searchInput.focus();
        });
    }

    function createChannelRow(channel) {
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

        const metaParts = [];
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

    function renderChannelsView() {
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

    async function loadSubscriptions({ forceRefresh = false } = {}) {
        if (!uiRefs) {
            return;
        }

        const api = window.YTComfortableSubscriptions;
        if (!api || typeof api.fetchSubscriptions !== 'function') {
            uiRefs.stateLoading.hidden = true;
            uiRefs.channelList.hidden = true;
            uiRefs.stateMessage.hidden = false;
            uiRefs.messageText.textContent = 'Модуль підписок недоступний.';
            uiRefs.btnRetry.hidden = false;
            return;
        }

        isLoadingSubscriptions = true;
        uiRefs.channelList.hidden = true;
        uiRefs.stateMessage.hidden = true;
        uiRefs.stateLoading.hidden = false;
        uiRefs.loadingLabel.textContent = 'Завантаження підписок...';

        try {
            const result = await api.fetchSubscriptions({
                forceRefresh,
                onProgress: (partialChannels) => {
                    if (isLoadingSubscriptions && uiRefs) {
                        uiRefs.loadingLabel.textContent = `Завантаження підписок... (${partialChannels.length})`;
                    }
                }
            });

            isLoadingSubscriptions = false;
            allChannels = Array.isArray(result?.channels) ? result.channels : [];

            if (allChannels.length === 0) {
                uiRefs.stateLoading.hidden = true;
                uiRefs.channelList.hidden = true;
                uiRefs.subsCount.hidden = true;
                uiRefs.stateMessage.hidden = false;
                uiRefs.btnRetry.hidden = false;
                uiRefs.messageText.textContent = result?.loggedOut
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

    function openSubscriptionsModal() {
        if (!ensurePageHost() || !uiRefs) {
            return;
        }

        isModalOpen = true;
        uiRefs.modalBackdrop.hidden = false;

        requestAnimationFrame(() => {
            uiRefs.searchInput.focus();
        });

        loadSubscriptions({ forceRefresh: false });
    }

    function closeSubscriptionsModal() {
        if (!isModalOpen || !uiRefs) {
            return;
        }
        isModalOpen = false;
        uiRefs.modalBackdrop.hidden = true;
    }

    function pauseActiveWatchVideoIfNeeded() {
        const activeVideos = document.querySelectorAll(
            'ytd-watch-flexy video, ytd-shorts video'
        );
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

    function closeOverlayGuideIfNeeded() {
        const ytdApp = document.querySelector('ytd-app');
        const guideDrawer = document.querySelector('tp-yt-app-drawer#guide');
        if (
            guideDrawer &&
            guideDrawer.hasAttribute('opened') &&
            (!ytdApp || !ytdApp.hasAttribute('guide-persistent-and-visible'))
        ) {
            const guideButton = document.querySelector('#guide-button button, #guide-button');
            if (guideButton && typeof guideButton.click === 'function') {
                guideButton.click();
            }
        }
    }

    function openDeckPage() {
        if (!ensurePageHost()) {
            return;
        }

        if (!isPageOpen()) {
            previousScrollY = window.scrollY;
            pauseActiveWatchVideoIfNeeded();
            document.documentElement.dataset.ytHelperPage = 'open';
            window.scrollTo(0, 0);
        }

        closeOverlayGuideIfNeeded();
        updateNavActiveState();
    }

    function closeDeckPage({ restoreScroll = false } = {}) {
        if (!isPageOpen()) {
            return;
        }

        closeSubscriptionsModal();
        delete document.documentElement.dataset.ytHelperPage;
        updateNavActiveState();

        if (restoreScroll) {
            window.scrollTo(0, previousScrollY);
        }
    }

    function scheduleSidebarCheck() {
        if (rafPending) {
            return;
        }
        rafPending = true;
        requestAnimationFrame(() => {
            rafPending = false;
            ensureSidebarEntries();
        });
    }

    function setupListeners() {
        window.addEventListener('yt-navigate-start', () => {
            closeDeckPage();
        });

        window.addEventListener('popstate', () => {
            closeDeckPage();
        });

        window.addEventListener('yt-navigate-finish', () => {
            scheduleSidebarCheck();
        });

        document.addEventListener('yt-guide-hover', () => {
            scheduleSidebarCheck();
        });

        // Закриття модального вікна по Escape
        window.addEventListener(
            'keydown',
            (event) => {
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
            (event) => {
                if (!event.isTrusted || !isPageOpen()) {
                    return;
                }
                const target = event.target;
                if (!(target instanceof Element)) {
                    return;
                }
                if (
                    target.closest(`#${GUIDE_ENTRY_ID}`) ||
                    target.closest(`#${MINI_GUIDE_ENTRY_ID}`) ||
                    target.closest(`#${PAGE_HOST_ID}`) ||
                    target.closest('#expander-item') ||
                    target.closest('#collapser-item')
                ) {
                    return;
                }

                if (
                    target.closest('ytd-guide-entry-renderer') ||
                    target.closest('ytd-mini-guide-entry-renderer') ||
                    target.closest('ytd-topbar-logo-renderer') ||
                    target.closest('a#logo') ||
                    target.closest('ytd-notification-renderer')
                ) {
                    closeDeckPage();
                }
            },
            true
        );

        document.addEventListener(
            'submit',
            (event) => {
                if (!isPageOpen()) {
                    return;
                }
                const target = event.target;
                if (
                    target instanceof Element &&
                    (target.closest('ytd-masthead') || target.closest('#masthead-container'))
                ) {
                    closeDeckPage();
                }
            },
            true
        );

        // Відстеження перемикання світлої / темної теми YouTube
        const themeObserver = new MutationObserver(() => {
            syncHostTheme();
        });
        themeObserver.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['dark']
        });

        // Легкий спостерігач для моменту появи/перемалювання лівого меню YouTube
        const domObserver = new MutationObserver((mutations) => {
            if (observerTimer !== null) {
                return;
            }
            const missingEntry =
                !document.getElementById(GUIDE_ENTRY_ID) ||
                !document.getElementById(MINI_GUIDE_ENTRY_ID);
            const guideChanged =
                !missingEntry &&
                mutations.some(
                    (m) => m.target instanceof Element && m.target.closest('ytd-guide-renderer') !== null
                );

            if (missingEntry || guideChanged) {
                observerTimer = window.setTimeout(() => {
                    observerTimer = null;
                    ensureSidebarEntries();
                }, 200);
            }
        });

        const observeRoot = document.body || document.documentElement;
        domObserver.observe(observeRoot, {
            childList: true,
            subtree: true
        });
    }

    function init() {
        ensureSidebarEntries();
        setupListeners();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
