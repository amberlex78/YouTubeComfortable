const YOU_HISTORY_LINK = 'a[href="/feed/history"], a[href^="/feed/history?"]';
const YOU_LIST_LINK = 'a[href="/feed/playlists"], a[href^="/feed/playlists?"], a[href="/playlist?list=WL"], a[href^="/playlist?list=WL&"], a[href="/playlist?list=LL"], a[href^="/playlist?list=LL&"]';
const YOU_POPUP_REQUIRED_ITEMS = `:has(${YOU_LIST_LINK}, a[href="/feed/you"], a[href^="/feed/you?"])`;
const YOU_POPUP_EXCLUDED_MAIN =
    ':not(:has(a[href="/"], a[href="/feed/subscriptions"], a[href="/feed/channels"]))';

export const YT_SELECTORS = Object.freeze({
    // Меню та секції
    guideRoot: [
        'ytd-guide-renderer',
        'tp-yt-app-drawer#guide #guide-content'
    ],
    miniGuideItems: [
        'ytd-mini-guide-renderer #items',
        'ytd-mini-guide-renderer [role="navigation"]'
    ],
    guideSectionsContainer: [
        'ytd-guide-renderer #sections',
        '#guide-content #sections'
    ],
    guideSectionSubscriptionsHeader: [
        'a[href="/feed/channels"], a[href^="/feed/channels?"]',
        'a[href="/feed/subscriptions"], a[href^="/feed/subscriptions?"]'
    ],
    guideSectionMainHome: ['a[href="/"], a[href^="/?"]'],
    directGuideSections: [
        ':scope > ytd-guide-section-renderer'
    ],
    sectionItemsContainer: [
        '#items'
    ],
    guideEntry: [
        'ytd-guide-entry-renderer',
        'yt-list-item-view-model'
    ],
    guideNewContentLink: [
        ':is(ytd-guide-entry-renderer, yt-list-item-view-model)[line-end-style="dot"] a[href]'
    ],

    guideLiveLink: [
        ':is(ytd-guide-entry-renderer, yt-list-item-view-model)[line-end-style="badge"] a[href]'
    ],

    // Секція «Ви» та попап
    youGuideSection: [
        'ytd-guide-renderer ytd-guide-collapsible-section-entry-renderer:has(a[href="/feed/you"], a[href^="/feed/you?"], a[href="/feed/history"])',
        'ytd-guide-renderer ytd-guide-section-renderer:has(a[href="/feed/you"], a[href^="/feed/you?"], a[href="/feed/history"]):not(:has(a[href="/"], a[href="/feed/subscriptions"], a[href="/feed/channels"]))'
    ],
    youCollapsibleEntry: [
        'ytd-guide-collapsible-entry-renderer'
    ],
    youExpanderTrigger: [
        '#expander-item a#endpoint',
        '#expander-item'
    ],
    youMiniPopupSheet: [
        `ytd-popup-container yt-sheet-view-model:has(${YOU_HISTORY_LINK})${YOU_POPUP_REQUIRED_ITEMS}${YOU_POPUP_EXCLUDED_MAIN}`,
        `ytd-popup-container ytd-guide-section-renderer:has(${YOU_HISTORY_LINK})${YOU_POPUP_REQUIRED_ITEMS}${YOU_POPUP_EXCLUDED_MAIN}`
    ],
    youHistoryLink: [YOU_HISTORY_LINK],
    youListLink: [YOU_LIST_LINK],
    youChannelLink: ['a[href^="/@"], a[href^="/channel/"], a[href^="/c/"], a[href^="/user/"]'],
    youCoursesLink: ['a[href="/feed/courses"], a[href^="/feed/courses?"], a[href^="/feed/courses_"]'],
    youPodcastsLink: [
        'a[href="/feed/podcasts"], a[href^="/feed/podcasts?"]',
        'a[href="https://www.youtube.com/feed/podcasts"], a[href^="https://www.youtube.com/feed/podcasts?"]'
    ],
    ironDropdown: [
        'tp-yt-iron-dropdown'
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
        '#expander-item',
        '#collapser-item'
    ],
    deckExitClickTargets: [
        'ytd-guide-entry-renderer',
        'ytd-mini-guide-entry-renderer',
        'ytd-popup-container yt-list-item-view-model',
        'ytd-topbar-logo-renderer',
        'a#logo',
        'ytd-notification-renderer'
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
