import type { ChannelMarkers, SubscriptionChannel, YouGuideItems } from '../shared/types';
import { findChannelIdForPage, getChannelPagePath } from './channel-page-parser';
import { safeDecodeHandle } from './json-utils';
import { queryAll, queryFirst, YT_SELECTORS } from './selectors';
import { onYtNavigation } from './spa';

const GUIDE_NAVIGATION_TIMEOUT_MS = 500;
// YouTube identifies channel pages with this root visual element in webCommandMetadata.
const CHANNEL_ROOT_VE = 3611;
let cancelPendingNavigation: (() => void) | undefined;
let markedSubscriptionsSection: Element | null = null;

export function readYouGuideItems(): YouGuideItems | null {
    const sections = [
        ...queryAll(document, YT_SELECTORS.youGuideSection),
        ...queryAll(document, YT_SELECTORS.youMiniPopupSheet)
    ];
    // The feed header can exist before the entries are populated.
    const readySections = sections.filter((section) =>
        queryFirst(section, YT_SELECTORS.youHistoryLink)
        && queryFirst(section, YT_SELECTORS.youListLink)
        && !queryAll(section, YT_SELECTORS.youCollapsibleEntry).some((row) =>
            !row.hasAttribute('expanded') && queryFirst(row, YT_SELECTORS.youExpanderTrigger)
        )
    );
    if (!readySections.length) return null;

    return {
        channel: readySections.some((section) => queryFirst(section, YT_SELECTORS.youChannelLink)),
        courses: readySections.some((section) => queryFirst(section, YT_SELECTORS.youCoursesLink)),
        podcasts: readySections.some((section) => queryFirst(section, YT_SELECTORS.youPodcastsLink))
    };
}

function findPrimaryGuideSection(sections: Element): Element | undefined {
    return Array.from(sections.children).find(
        (section) => queryFirst(section, YT_SELECTORS.guideSectionMainHome) !== null
    );
}

export function findPrimaryGuideItems(): HTMLElement | null {
    const sections = queryFirst(document, YT_SELECTORS.guideSectionsContainer);
    const primary = sections && findPrimaryGuideSection(sections);
    return primary ? queryFirst(primary, YT_SELECTORS.sectionItemsContainer) : null;
}

function findSubscriptionsGuideSection(sections: Element, primary?: Element): Element | null {
    // The primary guide can also link to the subscriptions feed.
    const candidates = Array.from(sections.children).filter((section) => section !== primary);
    for (const selector of YT_SELECTORS.guideSectionSubscriptionsHeader) {
        const section = candidates.find((candidate) => candidate.querySelector(selector));
        if (section) return section;
    }
    return null;
}

export function mountBeforeGuideSubscriptions(entry: HTMLElement): boolean {
    const sections = queryFirst(document, YT_SELECTORS.guideSectionsContainer);
    if (!sections) return false;

    const primary = findPrimaryGuideSection(sections);
    const subscriptions = findSubscriptionsGuideSection(sections, primary);
    if (!subscriptions) return false;

    if (primary) {
        // Keep both subscription blocks together when YouTube changes the guide order.
        if (primary.nextElementSibling !== entry) primary.after(entry);
        if (entry.nextElementSibling !== subscriptions) entry.after(subscriptions);
    } else if (entry.nextElementSibling !== subscriptions) {
        subscriptions.before(entry);
    }
    return true;
}

export function markSubscriptionsGuideSection(): void {
    const sections = queryFirst(document, YT_SELECTORS.guideSectionsContainer);
    const section = sections && findSubscriptionsGuideSection(sections, findPrimaryGuideSection(sections));
    if (section === markedSubscriptionsSection) return;

    markedSubscriptionsSection?.removeAttribute('data-ytc-native-subscriptions');
    section?.setAttribute('data-ytc-native-subscriptions', '');
    markedSubscriptionsSection = section;
}

function readGuideChannelMarkers(section: Element | null, selectors: readonly string[]): ChannelMarkers {
    const channelIds = new Set<string>();
    const handles = new Set<string>();
    if (section) {
        for (const link of queryAll<HTMLAnchorElement>(section, selectors)) {
            if (link.origin !== window.location.origin) continue;
            const [, first, second] = link.pathname.split('/');
            if (first === 'channel' && second) channelIds.add(second);
            const handle = safeDecodeHandle(link.pathname);
            if (handle) handles.add(handle.toLowerCase());
        }
    }
    return { channelIds, handles };
}

export function readGuideChannelActivity() {
    const sections = queryFirst(document, YT_SELECTORS.guideSectionsContainer);
    const section = sections && findSubscriptionsGuideSection(sections, findPrimaryGuideSection(sections));
    return {
        newContent: readGuideChannelMarkers(section, YT_SELECTORS.guideNewContentLink),
        live: readGuideChannelMarkers(section, YT_SELECTORS.guideLiveLink)
    };
}

export function closeOverlayGuideIfNeeded(): void {
    const appRoot = queryFirst(document, YT_SELECTORS.appRoot);
    const guideDrawer = queryFirst(document, YT_SELECTORS.guideDrawer);
    if (guideDrawer?.hasAttribute('opened') && !appRoot?.hasAttribute('guide-persistent-and-visible')) {
        queryFirst(document, YT_SELECTORS.guideToggleButton)?.click();
    }
}

export function getGuideChannelPath(channel: Pick<SubscriptionChannel, 'channelId' | 'url'>): string {
    const idPath = `/channel/${encodeURIComponent(channel.channelId)}`;
    if (!channel.url || !URL.canParse(channel.url, window.location.origin)) return idPath;

    const url = new URL(channel.url, window.location.origin);
    const path = url.origin === window.location.origin && getChannelPagePath(url.pathname);
    if (!path || (path.startsWith('/channel/') && path !== idPath)) return idPath;
    return path;
}

export function getActiveGuideChannelId(channels: readonly SubscriptionChannel[]): string | undefined {
    return findChannelIdForPage(window.location.pathname, channels);
}

export function navigateFromGuide(event: MouseEvent, channelId: string, url: string): void {
    if (event.defaultPrevented || event.button !== 0
        || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    const appRoot = queryFirst(document, YT_SELECTORS.appRoot);
    cancelPendingNavigation?.();
    if (!appRoot) return;

    const detail = {
        endpoint: {
            browseEndpoint: { browseId: channelId, canonicalBaseUrl: url },
            commandMetadata: {
                webCommandMetadata: {
                    url, webPageType: 'WEB_PAGE_TYPE_CHANNEL', rootVe: CHANNEL_ROOT_VE,
                    apiUrl: '/youtubei/v1/browse'
                }
            }
        }
    };
    const initialUrl = window.location.href;
    const stopListening = onYtNavigation({
        onNavigateStart: cancelNavigation,
        onHistoryStateChange: cancelNavigation
    });
    const fallback = window.setTimeout(() => {
        cancelNavigation();
        if (window.location.href === initialUrl) window.location.assign(url);
    }, GUIDE_NAVIGATION_TIMEOUT_MS);

    function cancelNavigation(): void {
        window.clearTimeout(fallback);
        stopListening();
        cancelPendingNavigation = undefined;
    }

    cancelPendingNavigation = cancelNavigation;
    try {
        // Firefox requires a page-readable copy of objects sent from the content script.
        const { cloneInto } = globalThis as typeof globalThis & {
            cloneInto?: (value: typeof detail, scope: Window) => typeof detail;
        };
        appRoot.dispatchEvent(new CustomEvent('yt-navigate', {
            bubbles: true,
            detail: cloneInto ? cloneInto(detail, window) : detail
        }));
        event.preventDefault();
        closeOverlayGuideIfNeeded();
    } catch {
        cancelNavigation();
        // The anchor still provides ordinary browser navigation.
    }
}
