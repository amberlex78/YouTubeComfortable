export const YT_SELECTORS = Object.freeze({
    // Меню та секції
    guideRoot: [
        'ytd-guide-renderer',
        'ytd-mini-guide-renderer'
    ],
    guideItems: ['ytd-guide-renderer #sections > ytd-guide-section-renderer > #items'],
    miniGuideItems: ['ytd-mini-guide-renderer #items'],
    guideShortcuts: [':scope > :is(ytd-guide-entry-renderer, yt-list-item-view-model)'],
    miniGuideShortcuts: [
        ':scope > ytd-mini-guide-entry-renderer:has(a[href="/"], a[href^="/?"], a[href^="/shorts"])',
        ':scope > ytd-mini-guide-entry-renderer:not(:has(a[href]:not([href=""]):not([href="#"]))):is([aria-label="Shorts" i], [aria-label="YouTube Shorts" i], :has([title="Shorts" i], [title="YouTube Shorts" i]))'
    ],
    guideSubscriptions: [
        'ytd-guide-renderer #items > ytd-guide-collapsible-section-entry-renderer:has(> #header a[href="/feed/subscriptions"], > #header a[href^="/feed/subscriptions?"])'
    ],
    guideNewContentLink: [
        ':is(ytd-guide-entry-renderer, yt-list-item-view-model)[line-end-style="dot"] a[href]'
    ],

    guideLiveLink: [
        ':is(ytd-guide-entry-renderer, yt-list-item-view-model)[line-end-style="badge"] a[href]'
    ],

    // Сторінка, плеєр і шапка
    pageManagerContainer: [
        'ytd-page-manager#page-manager',
        '#page-manager',
        '#content'
    ],
    channelBrowse: ['ytd-browse[page-subtype="channels"]:not([hidden])'],
    channelFeaturedVideo: [
        'ytd-channel-featured-content-renderer',
        'ytd-channel-video-player-renderer',
        '[context*="CHANNEL_TRAILER"]'
    ],
    watchOwner: [
        'ytd-watch-flexy:not([hidden]) ytd-video-owner-renderer',
        'ytd-watch-grid:not([hidden]) ytd-video-owner-renderer',
        'ytd-watch-flexy:not([hidden]) yt-video-owner-view-model',
        'ytd-watch-grid:not([hidden]) yt-video-owner-view-model'
    ],
    watchOwnerChannelLink: [
        '#channel-name a[href]',
        'a[href^="/channel/"]',
        'a[href^="/@"]',
        'a[href^="/c/"]',
        'a[href^="/user/"]'
    ],
    watchOwnerActions: [
        '#owner:has(> #subscribe-button)'
    ],
    channelActions: [
        'ytd-page-header-renderer yt-flexible-actions-view-model',
        'yt-page-header-view-model yt-flexible-actions-view-model',
        'ytd-c4-tabbed-header-renderer #buttons'
    ],
    channelActionRow: [
        '.yt-flexible-actions-view-model-wiz__action-row',
        '.ytFlexibleActionsViewModelActionRow',
        'div:has(> :is(.yt-flexible-actions-view-model-wiz__action, .ytFlexibleActionsViewModelAction))'
    ],
    channelSubscribed: [
        'ytd-subscribe-button-renderer[subscribed]',
        ':is(yt-subscribe-plus-button-view-model, yt-subscribe-button-view-model, subscribe-plus-button-view-model, subscribe-button-view-model) :is(yt-notification-bell-button-view-model, notification-bell-button-view-model, .ytSpecButtonShapeNextSecondaryIcon, .yt-spec-button-shape-next__secondary-icon)',
        '#notification-preference-button button'
    ],
    activeWatchVideos: [
        'ytd-watch-flexy video',
        'ytd-shorts video',
        'ytd-watch-grid video'
    ],
    appRoot: [
        'ytd-app'
    ],
    guideDrawer: [
        'tp-yt-app-drawer#guide',
        '#guide'
    ],
    guideToggleButton: [
        '#guide-button button',
        'ytd-masthead #guide-icon',
        '#guide-button'
    ],
    deckIgnoreClickTargets: [
        '#yt-comfortable-guide-entry',
        '#yt-comfortable-mini-guide-entry',
        '#yt-comfortable-page-host',
        '[data-ytc-nav]',
        '#expander-collapser-button',
        'ytd-guide-collapsible-section-entry-renderer[has-header-toggle-section] > #header:not(:has(a[href^="/"]))'
    ],
    deckExitClickTargets: [
        'ytd-guide-renderer :is(ytd-guide-entry-renderer, yt-list-item-view-model):has(a[href^="/"])',
        'ytd-guide-renderer :is(ytd-guide-entry-renderer, yt-list-item-view-model):not(:has(a[href]:not([href=""]):not([href="#"]))):is([title="Shorts" i], [aria-label="Shorts" i], :has([title="Shorts" i], [aria-label="Shorts" i]))',
        'ytd-mini-guide-entry-renderer:has(a[href^="/"])',
        'ytd-mini-guide-entry-renderer:not(:has(a[href]:not([href=""]):not([href="#"]))):is([aria-label="Shorts" i], :has([title="Shorts" i], [aria-label="Shorts" i]))',
        'ytd-popup-container yt-list-item-view-model',
        'ytd-topbar-logo-renderer',
        'a#logo',
        'ytd-notification-renderer'
    ],
    shortsFilterTriggers: [
        'ytd-search-sub-menu-renderer',
        '#filter-button'
    ],
    shortsFilterChips: [
        'yt-chip-cloud-chip-renderer',
        'ytm-chip-cloud-chip-renderer',
        'chip-view-model',
        'ytd-search-filter-renderer'
    ],
    mobileShortsThumbnailBadges: [
        'ytm-thumbnail-overlay-time-status-renderer[data-style="SHORTS"]'
    ],
    mastheadContainers: [
        'ytd-masthead',
        '#masthead-container',
        '#masthead'
    ]
} as const satisfies Record<string, readonly string[]>);

export function queryFirst<T extends Element = HTMLElement>(
    root: ParentNode,
    selectors: readonly string[]
): T | null {
    for (const selector of selectors) {
        try {
            const match = root.querySelector<T>(selector);
            if (match) {
                return match;
            }
        } catch {
            // Ігноруємо непідтримуваний селектор і переходимо до наступного fallback
        }
    }
    return null;
}

export function queryAll<T extends Element = HTMLElement>(
    root: ParentNode,
    selectors: readonly string[]
): T[] {
    const seen = new Set<T>();
    const results: T[] = [];

    for (const selector of selectors) {
        try {
            const matches = root.querySelectorAll<T>(selector);
            for (const el of matches) {
                if (!seen.has(el)) {
                    seen.add(el);
                    results.push(el);
                }
            }
        } catch {
            // Ігноруємо непідтримуваний селектор і переходимо до наступного fallback
        }
    }

    return results;
}

export function closestAny<T extends Element = HTMLElement>(
    el: Element,
    selectors: readonly string[]
): T | null {
    for (const selector of selectors) {
        try {
            const match = el.closest<T>(selector);
            if (match) {
                return match;
            }
        } catch {
            // Ігноруємо непідтримуваний селектор і переходимо до наступного fallback
        }
    }
    return null;
}
