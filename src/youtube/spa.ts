import { closestAny, YT_SELECTORS } from './selectors';

export interface YtNavigationHandlers {
    onNavigateStart?: () => void;
    onPageDataUpdated?: () => void;
    onNavigateFinish?: () => void;
    onHistoryStateChange?: () => void;
    onGuideHover?: () => void;
}

export interface ObserveYtGuideMutationsOptions {
    isEntryMissing: () => boolean;
    onShouldSync: () => void;
    debounceMs?: number;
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

export function observeYtLanguage(onChange: (lang: string) => void): () => void {
    let observer: MutationObserver | null = null;
    let lastLang = getYtLanguage();

    const emitIfChanged = (): void => {
        const nextLang = getYtLanguage();
        if (nextLang && nextLang !== lastLang) {
            lastLang = nextLang;
            onChange(nextLang);
        }
    };

    const attach = (): void => {
        const root = document.documentElement;
        if (!root || observer) {
            return;
        }
        emitIfChanged();
        observer = new MutationObserver(emitIfChanged);
        observer.observe(root, {
            attributes: true,
            attributeFilter: ['lang']
        });
    };

    if (document.documentElement) {
        attach();
    } else {
        document.addEventListener('DOMContentLoaded', attach, { once: true });
    }

    return () => {
        document.removeEventListener('DOMContentLoaded', attach);
        observer?.disconnect();
        observer = null;
    };
}

export function observeYtGuideMutations(options: ObserveYtGuideMutationsOptions): () => void {
    const { isEntryMissing, onShouldSync, debounceMs = 200 } = options;
    const observeRoot = document.body || document.documentElement;
    if (!observeRoot) {
        return () => undefined;
    }

    let timerId: number | null = null;

    const observer = new MutationObserver((mutations) => {
        if (timerId !== null) {
            return;
        }

        const missingEntry = isEntryMissing();
        const guideChanged =
            !missingEntry &&
            mutations.some(
                (m) =>
                    m.target instanceof Element &&
                    closestAny(m.target, YT_SELECTORS.guideRoot) !== null
            );

        if (missingEntry || guideChanged) {
            timerId = window.setTimeout(() => {
                timerId = null;
                onShouldSync();
            }, debounceMs);
        }
    });

    observer.observe(observeRoot, {
        childList: true,
        subtree: true
    });

    return () => {
        observer.disconnect();
        if (timerId !== null) {
            window.clearTimeout(timerId);
            timerId = null;
        }
    };
}
