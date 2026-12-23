import { YT_SELECTORS } from './selectors';

export interface YtNavigationHandlers {
    onNavigateStart?: () => void;
    onPageDataUpdated?: () => void;
    onNavigateFinish?: () => void;
    onHistoryStateChange?: () => void;
    onGuideHover?: () => void;
}

export function onYtNavigation(handlers: YtNavigationHandlers): () => void {
    const cleanups: Array<() => void> = [];

    if (handlers.onNavigateStart) {
        const listener = (): void => {
            handlers.onNavigateStart?.();
        };
        window.addEventListener('yt-navigate-start', listener);
        cleanups.push(() => window.removeEventListener('yt-navigate-start', listener));
    }

    if (handlers.onPageDataUpdated) {
        const listener = (): void => {
            handlers.onPageDataUpdated?.();
        };
        window.addEventListener('yt-page-data-updated', listener);
        cleanups.push(() => window.removeEventListener('yt-page-data-updated', listener));
    }

    if (handlers.onNavigateFinish) {
        const listener = (): void => {
            handlers.onNavigateFinish?.();
        };
        window.addEventListener('yt-navigate-finish', listener);
        cleanups.push(() => window.removeEventListener('yt-navigate-finish', listener));
    }

    if (handlers.onHistoryStateChange) {
        const listener = (): void => {
            handlers.onHistoryStateChange?.();
        };
        window.addEventListener('popstate', listener);
        window.addEventListener('hashchange', listener);
        cleanups.push(() => {
            window.removeEventListener('popstate', listener);
            window.removeEventListener('hashchange', listener);
        });
    }

    if (handlers.onGuideHover) {
        const listener = (): void => {
            handlers.onGuideHover?.();
        };
        document.addEventListener('yt-guide-hover', listener);
        cleanups.push(() => document.removeEventListener('yt-guide-hover', listener));
    }

    return () => {
        for (const cleanup of cleanups) {
            cleanup();
        }
    };
}

export function isYtDarkTheme(): boolean {
    return Boolean(document.documentElement?.hasAttribute('dark'));
}

export function observeYtTheme(onChange: (isDark: boolean) => void): () => void {
    const root = document.documentElement;
    if (!root) {
        return () => undefined;
    }

    const observer = new MutationObserver(() => {
        onChange(isYtDarkTheme());
    });

    observer.observe(root, {
        attributes: true,
        attributeFilter: ['dark']
    });

    return () => {
        observer.disconnect();
    };
}

export function getYtLanguage(): string {
    return document.documentElement?.getAttribute('lang')?.trim() ?? '';
}

export function observeYtGuideMutations(onShouldSync: () => void): () => void {
    const guideSelector = YT_SELECTORS.guideRoot.join(', ');
    const observeRoot = document.body || document.documentElement;
    if (!observeRoot) {
        return () => undefined;
    }

    let timerId: number | null = null;

    const observer = new MutationObserver((mutations) => {
        if (timerId !== null) {
            return;
        }

        // Either guide can be absent at a given viewport width or replaced during navigation.
        const guideChanged = mutations.some(({ target, addedNodes }) => {
            // Feed updates under the page manager cannot contain either guide.
            if (target instanceof Element && target.closest('ytd-page-manager')) return false;
            if (target instanceof Element && target.closest(guideSelector)) return true;
            for (const node of addedNodes) {
                if (node instanceof Element && (node.matches(guideSelector) || node.querySelector(guideSelector))) {
                    return true;
                }
            }
            return false;
        });

        if (guideChanged) {
            timerId = window.setTimeout(() => {
                timerId = null;
                onShouldSync();
            }, 200);
        }
    });

    observer.observe(observeRoot, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['href', 'line-end-style']
    });

    return () => {
        observer.disconnect();
        if (timerId !== null) {
            window.clearTimeout(timerId);
            timerId = null;
        }
    };
}
