import { getChannelPagePath, parseChannelPageId } from './channel-page-parser';
import { fetchYouTubeInitialPage } from './innertube-client';
import { queryAll, YT_SELECTORS } from './selectors';
import { onYtNavigation } from './spa';

export interface YouTubeChannelPage {
    row: HTMLElement;
    actions: HTMLElement;
    channelId: string;
    subscribed: boolean;
    loading: boolean;
    resolveChannelId: Promise<string>;
}

export function observeYouTubeChannelPage(onChange: (page: YouTubeChannelPage | null) => void): void {
    let path: string | null = null;
    let identity: Pick<YouTubeChannelPage, 'channelId' | 'loading' | 'resolveChannelId'> | undefined;
    let navigating = false;
    let timer: number | undefined;

    function sync(): void {
        if (navigating) return;
        const currentPath = getChannelPagePath(location.pathname);
        if (path !== currentPath) {
            path = currentPath;
            identity = undefined;
        }
        const browse = path ? queryAll(document, YT_SELECTORS.channelBrowse)
            .find((element) => element.getClientRects().length > 0) : undefined;
        const actions = browse && queryAll(browse, YT_SELECTORS.channelActions)
            .find((element) => element.getClientRects().length > 0 && element.children.length > 0);

        if (!currentPath || !actions) {
            onChange(null);
            return;
        }

        if (!identity) {
            const directId = currentPath.match(/^\/channel\/(UC[\w-]{22})$/)?.[1];
            const resolveChannelId = directId ? Promise.resolve(directId) :
                fetchYouTubeInitialPage(currentPath)
                    .then((result) => result.ok ? parseChannelPageId(result.initialData) : '')
                    .catch(() => '');
            const request = identity = { channelId: directId ?? '', loading: !directId, resolveChannelId };
            if (!directId) {
                void resolveChannelId.then((id) => {
                    request.channelId = id;
                    request.loading = false;
                    if (identity === request) schedule();
                });
            }
        }

        const row = queryAll(actions, YT_SELECTORS.channelActionRow)
            .filter((element) => element.getClientRects().length > 0).at(-1) ?? actions;
        const subscribed = queryAll(actions, YT_SELECTORS.channelSubscribed)
            .some((element) => element.getClientRects().length > 0);
        onChange({ row, actions, subscribed, ...identity });
    }

    function schedule(): void {
        if (timer !== undefined) return;
        timer = window.setTimeout(() => {
            timer = undefined;
            sync();
        }, 60);
    }

    // The header can hydrate after navigation or replace its controls after a subscription.
    const channelBrowse = YT_SELECTORS.channelBrowse.join(',');
    const pageManager = YT_SELECTORS.pageManagerContainer.join(',');
    const observer = new MutationObserver((changes) => {
        if (changes.some(({ target }) =>
            target instanceof Element && (
                target.matches(`:root, body, ${pageManager}`) || target.closest(channelBrowse)
            )
        )) schedule();
    });

    function watchPage(): void {
        navigating = false;
        observer.disconnect();
        if (getChannelPagePath(location.pathname)) {
            observer.observe(document.documentElement, {
                childList: true, subtree: true, attributes: true,
                attributeFilter: ['hidden', 'class', 'style', 'subscribed', 'page-subtype', 'lang', 'data-ytc-deck-page']
            });
        }
        schedule();
    }

    onYtNavigation({
        onNavigateStart: () => {
            navigating = true;
            observer.disconnect();
            onChange(null);
        },
        onNavigateFinish: watchPage,
        onPageDataUpdated: schedule,
        onHistoryStateChange: watchPage
    });
    watchPage();
}
