import { findChannelIdForPage, getChannelPagePath, parseChannelPageId } from './channel-page-parser';
import { fetchYouTubeInitialPage } from './innertube-client';
import { closestAny, queryAll, YT_SELECTORS } from './selectors';
import { isYtSignedOut, SIGNED_OUT_ATTRIBUTE } from './session';
import { onYtNavigation } from './spa';
import { getCachedSubscriptions } from './subscriptions-service';

export interface YouTubeChannelPage {
    row: HTMLElement;
    actions: HTMLElement;
    channelId: string;
    subscribed: boolean;
    loading: boolean;
    resolveChannelId: Promise<string>;
}

const NAVIGATING_RESET_TIMEOUT_MS = 10_000;

export function observeYouTubeChannelPage(onChange: (page: YouTubeChannelPage | null) => void): () => void {
    let path: string | null = null;
    let identity: Pick<YouTubeChannelPage, 'channelId' | 'loading' | 'resolveChannelId'> | undefined;
    let navigating = false;
    let timer: number | undefined;
    let navigatingResetTimer: number | undefined;

    function clearScheduledSync(): void {
        if (timer !== undefined) {
            window.clearTimeout(timer);
            timer = undefined;
        }
    }

    function clearNavigatingReset(): void {
        if (navigatingResetTimer !== undefined) {
            window.clearTimeout(navigatingResetTimer);
            navigatingResetTimer = undefined;
        }
    }

    function sync(): void {
        if (navigating) return;
        // Covered controls retain their layout boxes under the deck.
        if (document.documentElement.dataset.ytcDeckPage === 'open') {
            onChange(null);
            return;
        }
        const watch = location.pathname === '/watch';
        const owner = watch ? queryAll(document, YT_SELECTORS.watchOwner)
            .find((element) => element.getClientRects().length > 0) : undefined;
        const ownerLink = owner && queryAll(owner, YT_SELECTORS.watchOwnerChannelLink)
            .find((element): element is HTMLAnchorElement => element instanceof HTMLAnchorElement);
        const currentPath = watch
            ? ownerLink && ownerLink.origin === location.origin ? getChannelPagePath(ownerLink.pathname) : null
            : getChannelPagePath(location.pathname);
        if (path !== currentPath) {
            path = currentPath;
            identity = undefined;
        }
        const browse = path ? queryAll(document, YT_SELECTORS.channelBrowse)
            .find((element) => element.getClientRects().length > 0) : undefined;
        const actions = watch ? owner && (closestAny(owner, YT_SELECTORS.watchOwnerActions) ?? owner)
            : browse && queryAll(browse, YT_SELECTORS.channelActions)
            .find((element) => element.getClientRects().length > 0 && element.children.length > 0);

        if (!currentPath || !actions || isYtSignedOut()) {
            onChange(null);
            return;
        }

        if (!identity || (!identity.loading && !identity.channelId)) {
            const candidateId = findChannelIdForPage(currentPath, getCachedSubscriptions()?.channels ?? []);
            const knownId = candidateId && /^UC[\w-]{22}$/.test(candidateId) ? candidateId : '';
            if (knownId) {
                identity = { channelId: knownId, loading: false, resolveChannelId: Promise.resolve(knownId) };
            } else if (!identity) {
                const resolveChannelId = fetchYouTubeInitialPage(currentPath)
                    .then((result) => result.ok ? parseChannelPageId(result.initialData) : '')
                    .catch(() => '');
                const request: Pick<YouTubeChannelPage, 'channelId' | 'loading' | 'resolveChannelId'> = {
                    channelId: '',
                    loading: true,
                    resolveChannelId
                };
                identity = request;
                void resolveChannelId.then((id) => {
                    request.channelId = id;
                    request.loading = false;
                    if (identity === request) schedule();
                });
            }
        }

        const row = watch ? actions : queryAll(actions, YT_SELECTORS.channelActionRow)
            .filter((element) => element.getClientRects().length > 0).at(-1) ?? actions;
        const subscribed = queryAll(actions, YT_SELECTORS.channelSubscribed)
            .some((element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible');
        onChange({ row, actions, subscribed, ...identity });
    }

    function schedule(): void {
        if (timer !== undefined) return;
        timer = window.setTimeout(() => {
            timer = undefined;
            sync();
        }, 60);
    }

    // Channel headers and video owners can hydrate after navigation or replace subscription controls.
    const channelBrowse = YT_SELECTORS.channelBrowse.join(',');
    const watchOwner = YT_SELECTORS.watchOwner.join(',');
    const watchActions = YT_SELECTORS.watchOwnerActions.join(',');
    const pageManager = YT_SELECTORS.pageManagerContainer.join(',');
    const observer = new MutationObserver((changes) => {
        if (changes.some(({ target, addedNodes }) =>
            target instanceof Element && (
                target.matches(`:root, body, ${pageManager}`) || target.closest(`${channelBrowse}, ${watchOwner}, ${watchActions}`)
                || Array.from(addedNodes).some((node) =>
                    node instanceof Element && (node.matches(watchOwner) || node.querySelector(watchOwner)))
            )
        )) schedule();
    });

    function watchPage(): void {
        navigating = false;
        clearNavigatingReset();
        observer.disconnect();
        if (getChannelPagePath(location.pathname) || location.pathname === '/watch') {
            observer.observe(document.documentElement, {
                childList: true, subtree: true, attributes: true,
                attributeFilter: [
                    'hidden', 'class', 'style', 'href', 'subscribed', 'page-subtype',
                    'lang', 'data-ytc-deck-page', SIGNED_OUT_ATTRIBUTE
                ]
            });
        }
        schedule();
    }

    const stopNavigation = onYtNavigation({
        onNavigateStart: () => {
            navigating = true;
            clearScheduledSync();
            clearNavigatingReset();
            observer.disconnect();
            onChange(null);
            navigatingResetTimer = window.setTimeout(() => {
                navigatingResetTimer = undefined;
                if (navigating) watchPage();
            }, NAVIGATING_RESET_TIMEOUT_MS);
        },
        onNavigateFinish: watchPage,
        onPageDataUpdated: schedule,
        onHistoryStateChange: watchPage
    });
    watchPage();

    return () => {
        clearScheduledSync();
        clearNavigatingReset();
        observer.disconnect();
        stopNavigation();
    };
}
