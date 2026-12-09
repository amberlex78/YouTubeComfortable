import { syncGuideSections } from '../content/content-controller';
import { getDeckMessages, resolveLocale, type SupportedLocale } from '../shared/i18n';
import { closestAny, queryAll, queryFirst, YT_SELECTORS } from '../youtube/selectors';
import {
    getYtLanguage,
    isYtDarkTheme,
    observeYtGuideMutations,
    observeYtLanguage,
    observeYtTheme,
    onYtNavigation
} from '../youtube/spa';

export const GUIDE_ENTRY_ID = 'yt-comfortable-guide-entry';
export const MINI_GUIDE_ENTRY_ID = 'yt-comfortable-mini-guide-entry';
export const PAGE_HOST_ID = 'yt-comfortable-page-host';
export const DECK_HASH = '#ytc-deck';

type NavType = 'guide' | 'mini-guide';

export interface DeckHostBridgeOptions {
    onMountShadowRoot: (shadowRoot: ShadowRoot, locale: SupportedLocale) => void;
    onLocaleChange?: (locale: SupportedLocale) => void;
    onBeforeClose?: () => void;
}

export interface DeckHostBridge {
    getLocale: () => SupportedLocale;
    isPageOpen: () => boolean;
    ensurePageHost: () => ShadowRoot | null;
    openDeckPage: (options?: { updateHistory?: boolean }) => void;
    closeDeckPage: (options?: { restoreScroll?: boolean; clearHash?: boolean }) => void;
    ensureSidebarEntries: () => void;
    start: () => void;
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

export function createDeckHostBridge(options: DeckHostBridgeOptions): DeckHostBridge {
    let pageHost: HTMLDivElement | null = null;
    let shadowRoot: ShadowRoot | null = null;
    let previousScrollY = 0;
    let rafPending = false;
    let started = false;
    let currentLocale: SupportedLocale = resolveLocale(getYtLanguage());

    function syncNavEntryLabels(): void {
        const navLabel = getDeckMessages(currentLocale).navLabel;
        for (const id of [GUIDE_ENTRY_ID, MINI_GUIDE_ENTRY_ID]) {
            const entry = document.getElementById(id);
            if (!entry) {
                continue;
            }
            entry.setAttribute('title', navLabel);
            const label = entry.querySelector<HTMLElement>('.ytc-nav-label');
            if (label) {
                label.textContent = navLabel;
            }
        }
    }

    function syncLocaleIfNeeded(): void {
        const rawLang = getYtLanguage();
        if (!rawLang) {
            return;
        }
        const nextLocale = resolveLocale(rawLang);
        if (nextLocale === currentLocale) {
            return;
        }
        currentLocale = nextLocale;
        syncNavEntryLabels();
        options.onLocaleChange?.(currentLocale);
    }

    function isPageOpen(): boolean {
        return document.documentElement.dataset.ytcDeckPage === 'open';
    }

    function syncHostTheme(isDark = isYtDarkTheme()): void {
        if (!pageHost) {
            return;
        }
        pageHost.toggleAttribute('data-dark', isDark);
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

    function buildNavEntry(id: string, navType: NavType): HTMLDivElement {
        const navLabel = getDeckMessages(currentLocale).navLabel;
        const el = document.createElement('div');
        el.id = id;
        el.dataset.ytcNav = navType;
        el.dataset.active = String(isPageOpen());
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.setAttribute('title', navLabel);

        const icon = createNavIconElement();
        const label = document.createElement('span');
        label.className = 'ytc-nav-label';
        label.textContent = navLabel;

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

    function ensurePageHost(): ShadowRoot | null {
        const container = queryFirst(document, YT_SELECTORS.pageManagerContainer);
        if (!container) {
            return null;
        }

        if (!pageHost || !shadowRoot) {
            syncLocaleIfNeeded();
            pageHost = document.createElement('div');
            pageHost.id = PAGE_HOST_ID;
            shadowRoot = pageHost.attachShadow({ mode: 'open' });
            options.onMountShadowRoot(shadowRoot, currentLocale);
        }

        if (pageHost.parentElement !== container) {
            container.appendChild(pageHost);
        }

        syncHostTheme();
        return shadowRoot;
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

        options.onBeforeClose?.();
        delete document.documentElement.dataset.ytcDeckPage;
        updateNavActiveState();

        if (clearHash && window.location.hash === DECK_HASH) {
            window.history.replaceState(
                null,
                '',
                window.location.pathname + window.location.search
            );
        }

        if (restoreScroll) {
            window.scrollTo(0, previousScrollY);
        }
    }

    function ensureSidebarEntries(): void {
        syncLocaleIfNeeded();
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
                if (
                    target instanceof Element &&
                    closestAny(target, YT_SELECTORS.mastheadContainers)
                ) {
                    closeDeckPage();
                }
            },
            true
        );

        observeYtTheme((isDark) => {
            syncHostTheme(isDark);
        });

        observeYtLanguage(() => {
            syncLocaleIfNeeded();
        });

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

    function start(): void {
        if (started) {
            return;
        }
        started = true;
        ensureSidebarEntries();
        setupListeners();
        if (window.location.hash === DECK_HASH) {
            openDeckPage({ updateHistory: false });
        }
    }

    return {
        getLocale: () => currentLocale,
        isPageOpen,
        ensurePageHost,
        openDeckPage,
        closeDeckPage,
        ensureSidebarEntries,
        start
    };
}
