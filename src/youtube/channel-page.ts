import { getChannelPagePath, parseChannelPageId } from './channel-page-parser';
import { fetchYouTubeInitialPage } from './innertube-client';
import { extractYtCfg } from './json-utils';
import { closestAny, queryAll, YT_SELECTORS } from './selectors';
import { onYtNavigation } from './spa';

const SIGNED_OUT_ATTRIBUTE = 'yt-signed-out';

export interface YouTubeChannelPage {
    row: HTMLElement;
    actions: HTMLElement;
    channelId: string;
    subscribed: boolean;
    loading: boolean;
    resolveChannelId: Promise<string>;
}

function readInitialSignedOut(): boolean {
    for (const script of Array.from(document.scripts).reverse()) {
        const source = script.text;
        if (!source.includes('"LOGGED_IN"')) continue;

        const { LOGGED_IN } = extractYtCfg(source);
        if (typeof LOGGED_IN === 'boolean') return !LOGGED_IN;
    }
    return false;
}

export function observeYouTubeChannelPage(onChange: (page: YouTubeChannelPage | null) => void): void {
    let path: string | null = null;
    let identity: Pick<YouTubeChannelPage, 'channelId' | 'loading' | 'resolveChannelId'> | undefined;
    let navigating = false;
    let timer: number | undefined;
    let initiallySignedOut: boolean | undefined;

    function isSignedOut(): boolean {
        initiallySignedOut ??= readInitialSignedOut();
        return initiallySignedOut || document.documentElement.hasAttribute(SIGNED_OUT_ATTRIBUTE);
    }

    function sync(): void {
        if (navigating) return;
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

        if (!currentPath || !actions || isSignedOut()) {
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
