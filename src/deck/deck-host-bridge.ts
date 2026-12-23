import { closestAny, queryAll, queryFirst, YT_SELECTORS } from '../youtube/selectors';
import { closeOverlayGuideIfNeeded } from '../youtube/guide';
import {
    isYtDarkTheme,
    observeYtGuideMutations,
    observeYtTheme,
    onYtNavigation
} from '../youtube/spa';

export const GUIDE_ENTRY_ID = 'yt-comfortable-guide-entry';
export const MINI_GUIDE_ENTRY_ID = 'yt-comfortable-mini-guide-entry';
export const PAGE_HOST_ID = 'yt-comfortable-page-host';
export const DECK_HASH = '#ytc-deck';

// Native shortcuts may target the current page and never start a SPA navigation.
const EXIT_FALLBACK_MS = 500;
const NAVIGATION_TIMEOUT_MS = 10_000;

type NavType = 'guide' | 'mini-guide';

export interface DeckHostBridgeOptions {
    navLabel: string;
    onMountShadowRoot: (shadowRoot: ShadowRoot) => void;
    onBeforeClose?: () => void;
    onSidebarSynced?: () => void;
}

export interface DeckHostBridge {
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

function syncGuideEntryWidth(itemsContainer: HTMLElement, entry: HTMLElement, shortcuts: HTMLElement[]): void {
    const sibling = shortcuts.find((el) => el.offsetWidth > 0);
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

export function createDeckHostBridge(options: DeckHostBridgeOptions): DeckHostBridge {
    let pageHost: HTMLDivElement | null = null;
    let shadowRoot: ShadowRoot | null = null;
    let previousScrollY = 0;
    let rafPending = false;
    let started = false;
    let pendingExit: {
        timer: number;
        renderTimer?: number;
        originPath: string;
        dataUpdated: boolean;
        finished: boolean;
        scheduled: boolean;
    } | undefined;

    function cancelPendingExit(): void {
        if (pendingExit === undefined) return;
        window.clearTimeout(pendingExit.timer);
        window.clearTimeout(pendingExit.renderTimer);
        pendingExit = undefined;
    }

    // Keep the previous YouTube page hidden until the destination is rendered.
    function deferExit(timeout: number): void {
        if (!isPageOpen()) return;
        cancelPendingExit();
        pendingExit = {
            timer: window.setTimeout(() => closeDeckPage(), timeout),
            originPath: window.location.pathname + window.location.search,
            dataUpdated: false,
            finished: false,
            scheduled: false
        };
    }

    function revealAfterRender(): void {
        const exit = pendingExit;
        if (!exit || exit.scheduled) return;
        // Data alone can be a refresh of the old page. Require a route change
        // before using it as a substitute for a missing navigation finish.
        if (!exit.finished && (!exit.dataUpdated ||
            window.location.pathname + window.location.search === exit.originPath)) return;
        if (!exit.finished || !exit.dataUpdated) {
            exit.renderTimer ??= window.setTimeout(() => {
                if (pendingExit === exit) scheduleReveal();
            }, EXIT_FALLBACK_MS);
            return;
        }
        scheduleReveal();
    }

    function scheduleReveal(): void {
        const exit = pendingExit;
        if (!exit || exit.scheduled) return;
        window.clearTimeout(exit.renderTimer);
        exit.scheduled = true;
        // A frame callback runs before paint. Give YouTube a rendering opportunity
        // with the deck still covering the page, including callbacks queued after ours.
        requestAnimationFrame(() => {
            if (pendingExit !== exit) return;
            requestAnimationFrame(() => {
                if (pendingExit === exit) closeDeckPage();
            });
        });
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
        const el = document.createElement('div');
        el.id = id;
        el.dataset.ytcNav = navType;
        el.dataset.active = String(isPageOpen());
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.setAttribute('title', options.navLabel);
        el.setAttribute('aria-label', options.navLabel);

        const icon = createNavIconElement();
        const label = document.createElement('span');
        label.className = 'ytc-nav-label';
        label.textContent = options.navLabel;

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
            pageHost = document.createElement('div');
            pageHost.id = PAGE_HOST_ID;
            shadowRoot = pageHost.attachShadow({ mode: 'open' });
            options.onMountShadowRoot(shadowRoot);
        }

        if (pageHost.parentElement !== container) {
            container.appendChild(pageHost);
        }

        syncHostTheme();
        return shadowRoot;
    }

    function openDeckPage({ updateHistory = true }: { updateHistory?: boolean } = {}): void {
        cancelPendingExit();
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
        options.onSidebarSynced?.();
    }

    function closeDeckPage({
        restoreScroll = false,
        clearHash = true
    }: { restoreScroll?: boolean; clearHash?: boolean } = {}): void {
        if (!isPageOpen()) {
            return;
        }

        cancelPendingExit();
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
        options.onSidebarSynced?.();
    }

    function ensureNavEntry(navType: NavType): void {
        const mini = navType === 'mini-guide';
        const items = queryFirst(document, mini ? YT_SELECTORS.miniGuideItems : YT_SELECTORS.guideItems);
        if (!items) return;

        // Only top-level shortcuts precede the deck. The collapsible sections belong below it.
        const shortcuts = queryAll(items, mini ? YT_SELECTORS.miniGuideShortcuts : YT_SELECTORS.guideShortcuts);
        const last = shortcuts.at(-1);
        if (!last) return;

        const id = mini ? MINI_GUIDE_ENTRY_ID : GUIDE_ENTRY_ID;
        const entry = document.getElementById(id) ?? buildNavEntry(id, navType);
        if (last.nextElementSibling !== entry) last.after(entry);
        entry.dataset.active = String(isPageOpen());
        if (!mini) syncGuideEntryWidth(items, entry, shortcuts);
    }

    function ensureSidebarEntries(): void {
        ensureNavEntry('guide');
        ensureNavEntry('mini-guide');
        options.onSidebarSynced?.();

        if (isPageOpen() && !pageHost?.isConnected) {
            ensurePageHost();
        } else if (window.location.hash === DECK_HASH && !isPageOpen()) {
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
            } else if (pendingExit === undefined) {
                closeDeckPage({ clearHash: false });
            }
        };

        onYtNavigation({
            onNavigateStart: () => deferExit(NAVIGATION_TIMEOUT_MS),
            onHistoryStateChange: () => {
                syncDeckWithHash();
                revealAfterRender();
                scheduleSidebarCheck();
            },
            onPageDataUpdated: () => {
                if (pendingExit) pendingExit.dataUpdated = true;
                revealAfterRender();
            },
            onNavigateFinish: () => {
                if (pendingExit) pendingExit.finished = true;
                revealAfterRender();
                scheduleSidebarCheck();
            },
            onGuideHover: () => {
                scheduleSidebarCheck();
            }
        });

        document.addEventListener(
            'click',
            (event: MouseEvent) => {
                if (!event.isTrusted || !isPageOpen() || event.button !== 0
                    || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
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
                    deferExit(EXIT_FALLBACK_MS);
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
                    deferExit(EXIT_FALLBACK_MS);
                }
            },
            true
        );

        observeYtTheme((isDark) => {
            syncHostTheme(isDark);
        });

        observeYtGuideMutations(ensureSidebarEntries);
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
        isPageOpen,
        ensurePageHost,
        openDeckPage,
        closeDeckPage,
        ensureSidebarEntries,
        start
    };
}
