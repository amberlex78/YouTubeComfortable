import { getChannelPagePath } from './channel-page-parser';
import { closestAny, queryAll, YT_SELECTORS } from './selectors';
import { onYtNavigation } from './spa';

const MARKER = 'data-ytc-channel-featured-video';

function isChannelHome(): boolean {
    const { pathname } = window.location;
    const channelPath = getChannelPagePath(pathname);
    if (!channelPath) return false;

    const tab = pathname.slice(channelPath.length);
    return tab === '' || tab === '/' || tab === '/featured' || tab === '/featured/';
}

export function initChannelFeaturedVideoFilter(): (hidden: boolean) => void {
    const selectors = YT_SELECTORS.channelFeaturedVideo;
    let hidden = false;
    let frame: number | undefined;

    function sync(): void {
        const matches = new Set(hidden && isChannelHome() ? queryAll<Element>(document, selectors) : []);
        for (const marked of document.querySelectorAll(`[${MARKER}]`)) {
            if (!matches.has(marked)) marked.removeAttribute(MARKER);
        }

        for (const block of matches) {
            block.setAttribute(MARKER, '');
            for (const video of block.querySelectorAll('video')) {
                if (!video.paused) video.pause();
            }
        }
    }

    function pauseFeaturedVideo(event: Event): void {
        const video = event.target;
        if (video instanceof HTMLVideoElement && isChannelHome() && closestAny(video, selectors)) {
            video.pause();
        }
    }

    const observer = new MutationObserver(() => {
        if (frame !== undefined) return;
        frame = window.requestAnimationFrame(() => {
            frame = undefined;
            sync();
        });
    });

    function watchPage(): void {
        observer.disconnect();
        if (frame !== undefined) {
            window.cancelAnimationFrame(frame);
            frame = undefined;
        }

        if (hidden && isChannelHome()) {
            observer.observe(document, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['context']
            });
        }
        sync();
    }

    onYtNavigation({
        onPageDataUpdated: watchPage,
        onNavigateFinish: watchPage,
        onHistoryStateChange: watchPage
    });

    return (shouldHide) => {
        if (hidden === shouldHide) return;
        hidden = shouldHide;
        if (hidden) {
            document.addEventListener('play', pauseFeaturedVideo, true);
        } else {
            document.removeEventListener('play', pauseFeaturedVideo, true);
        }
        watchPage();
    };
}
