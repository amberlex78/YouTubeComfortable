import { queryAll, YT_SELECTORS } from './selectors';

const SHORTS_CHIP_ATTR = 'data-ytc-shorts-chip';
const SHORTS_BADGE_ATTR = 'data-ytc-shorts-badge';
const OBSERVED_SELECTOR = [
    ...YT_SELECTORS.shortsFilterChips,
    ...YT_SELECTORS.mobileShortsThumbnailBadges
].join(', ');

function isExactShortsChipLabel(chip: Element): boolean {
    const labelTarget =
        chip.querySelector('.ytChipShapeChip, #text, yt-formatted-string, a#endpoint') ?? chip;
    const text = labelTarget.textContent?.trim() ?? '';
    return /^shorts$/i.test(text);
}

export function syncShortsDomMarkers(root: ParentNode = document): void {
    for (const chip of queryAll(root, YT_SELECTORS.shortsFilterChips)) {
        if (isExactShortsChipLabel(chip)) {
            if (!chip.hasAttribute(SHORTS_CHIP_ATTR)) {
                chip.setAttribute(SHORTS_CHIP_ATTR, '');
            }
        } else if (chip.hasAttribute(SHORTS_CHIP_ATTR)) {
            chip.removeAttribute(SHORTS_CHIP_ATTR);
        }
    }

    for (const badge of queryAll(root, YT_SELECTORS.mobileShortsThumbnailBadges)) {
        if (!badge.hasAttribute(SHORTS_BADGE_ATTR)) {
            badge.setAttribute(SHORTS_BADGE_ATTR, '');
        }
    }
}

export function observeShortsDomMarkers(): () => void {
    const observeRoot = document.documentElement;
    if (!observeRoot) {
        return () => undefined;
    }

    let rafId: number | null = null;
    const scheduleSync = (): void => {
        if (rafId !== null) return;
        rafId = window.requestAnimationFrame(() => {
            rafId = null;
            syncShortsDomMarkers();
        });
    };

    const observer = new MutationObserver((mutations) => {
        if (rafId !== null) return;
        for (const mutation of mutations) {
            if (mutation.type === 'characterData') {
                const parent = mutation.target.parentElement;
                if (parent?.closest(OBSERVED_SELECTOR)) {
                    scheduleSync();
                    return;
                }
                continue;
            }
            if (mutation.target instanceof Element && mutation.target.closest(OBSERVED_SELECTOR)) {
                scheduleSync();
                return;
            }
            for (const node of mutation.addedNodes) {
                if (
                    node instanceof Element &&
                    (node.matches(OBSERVED_SELECTOR) || Boolean(node.querySelector(OBSERVED_SELECTOR)))
                ) {
                    scheduleSync();
                    return;
                }
            }
        }
    });

    observer.observe(observeRoot, {
        childList: true,
        subtree: true,
        characterData: true
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => syncShortsDomMarkers(), { once: true });
    } else {
        syncShortsDomMarkers();
    }

    return () => {
        observer.disconnect();
        if (rafId !== null) {
            window.cancelAnimationFrame(rafId);
            rafId = null;
        }
    };
}
