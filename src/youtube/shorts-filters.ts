import { closestAny, queryAll, YT_SELECTORS } from './selectors';

const SHORTS_CHIP_ATTR = 'data-ytc-shorts-chip';
const SHORTS_BADGE_ATTR = 'data-ytc-shorts-badge';
const SHORTS_CHIP_LABEL_RE = /^(?:youtube\s+)?shorts$/i;

export function syncShortsDomMarkers(root: ParentNode = document): void {
    for (const chip of queryAll(root, YT_SELECTORS.shortsFilterChips)) {
        const isExactShorts = SHORTS_CHIP_LABEL_RE.test(chip.textContent?.trim() ?? '');
        if (isExactShorts) {
            chip.setAttribute(SHORTS_CHIP_ATTR, '');
        } else if (chip.hasAttribute(SHORTS_CHIP_ATTR)) {
            chip.removeAttribute(SHORTS_CHIP_ATTR);
        }
    }

    for (const badge of queryAll(root, YT_SELECTORS.mobileShortsThumbnailBadges)) {
        badge.setAttribute(SHORTS_BADGE_ATTR, '');
    }
}

export function initShortsFilterTriggerSync(): () => void {
    let timerId: number | null = null;

    const onClick = (event: MouseEvent): void => {
        if (!(event.target instanceof Element)) return;
        if (!closestAny(event.target, YT_SELECTORS.shortsFilterTriggers)) return;

        if (timerId !== null) window.clearTimeout(timerId);
        timerId = window.setTimeout(() => {
            timerId = null;
            syncShortsDomMarkers();
        }, 120);
    };

    document.addEventListener('click', onClick, true);
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => syncShortsDomMarkers(), { once: true });
    } else {
        syncShortsDomMarkers();
    }

    return () => {
        document.removeEventListener('click', onClick, true);
        if (timerId !== null) {
            window.clearTimeout(timerId);
            timerId = null;
        }
    };
}
