import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    getYtLanguage,
    isYtDarkTheme,
    observeYtGuideMutations,
    observeYtTheme,
    onYtNavigation
} from '../src/youtube/spa';

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

class FakeEventTarget {
    private readonly listeners = new Map<string, Set<EventListener>>();

    addEventListener(type: string, listener: EventListener): void {
        let bucket = this.listeners.get(type);
        if (!bucket) {
            bucket = new Set();
            this.listeners.set(type, bucket);
        }
        bucket.add(listener);
    }

    removeEventListener(type: string, listener: EventListener): void {
        this.listeners.get(type)?.delete(listener);
    }

    dispatch(type: string): void {
        for (const listener of this.listeners.get(type) ?? []) {
            listener({ type } as Event);
        }
    }

    listenerCount(type: string): number {
        return this.listeners.get(type)?.size ?? 0;
    }
}

class FakeElement {
    constructor(
        private readonly options: {
            inPageManager?: boolean;
            inGuide?: boolean;
            matchesGuide?: boolean;
            containsGuide?: boolean;
        } = {}
    ) {}

    closest(selector: string): FakeElement | null {
        if (selector === 'ytd-page-manager') {
            return this.options.inPageManager ? this : null;
        }
        return this.options.inGuide ? this : null;
    }

    matches(_selector: string): boolean {
        return Boolean(this.options.matchesGuide);
    }

    querySelector(_selector: string): FakeElement | null {
        return this.options.containsGuide ? this : null;
    }
}

describe('youtube spa helpers', () => {
    it('subscribes to YouTube SPA and history events and cleans up all listeners', () => {
        const fakeWindow = new FakeEventTarget();
        const fakeDocument = new FakeEventTarget();
        vi.stubGlobal('window', fakeWindow);
        vi.stubGlobal('document', fakeDocument);

        const onNavigateStart = vi.fn();
        const onPageDataUpdated = vi.fn();
        const onNavigateFinish = vi.fn();
        const onHistoryStateChange = vi.fn();
        const onGuideHover = vi.fn();

        const stop = onYtNavigation({
            onNavigateStart,
            onPageDataUpdated,
            onNavigateFinish,
            onHistoryStateChange,
            onGuideHover
        });

        fakeWindow.dispatch('yt-navigate-start');
        fakeWindow.dispatch('yt-page-data-updated');
        fakeWindow.dispatch('yt-navigate-finish');
        fakeWindow.dispatch('popstate');
        fakeWindow.dispatch('hashchange');
        fakeDocument.dispatch('yt-guide-hover');

        expect(onNavigateStart).toHaveBeenCalledTimes(1);
        expect(onPageDataUpdated).toHaveBeenCalledTimes(1);
        expect(onNavigateFinish).toHaveBeenCalledTimes(1);
        expect(onHistoryStateChange).toHaveBeenCalledTimes(2);
        expect(onGuideHover).toHaveBeenCalledTimes(1);

        stop();

        expect(fakeWindow.listenerCount('yt-navigate-start')).toBe(0);
        expect(fakeWindow.listenerCount('yt-page-data-updated')).toBe(0);
        expect(fakeWindow.listenerCount('yt-navigate-finish')).toBe(0);
        expect(fakeWindow.listenerCount('popstate')).toBe(0);
        expect(fakeWindow.listenerCount('hashchange')).toBe(0);
        expect(fakeDocument.listenerCount('yt-guide-hover')).toBe(0);
    });

    it('reads dark theme and language attributes and observes dark theme changes', () => {
        let dark = true;
        let lang: string | null = '  uk-UA  ';
        let observerCallback: MutationCallback | undefined;
        const observe = vi.fn();
        const disconnect = vi.fn();

        vi.stubGlobal('MutationObserver', class {
            constructor(callback: MutationCallback) {
                observerCallback = callback;
            }
            observe = observe;
            disconnect = disconnect;
        });
        vi.stubGlobal('document', {
            documentElement: {
                hasAttribute: (name: string) => name === 'dark' && dark,
                getAttribute: (name: string) => (name === 'lang' ? lang : null)
            }
        });

        expect(isYtDarkTheme()).toBe(true);
        expect(getYtLanguage()).toBe('uk-UA');

        const onChange = vi.fn();
        const stop = observeYtTheme(onChange);

        expect(observe).toHaveBeenCalledWith(expect.anything(), {
            attributes: true,
            attributeFilter: ['dark']
        });

        dark = false;
        observerCallback?.([], {} as MutationObserver);
        expect(onChange).toHaveBeenCalledWith(false);

        lang = null;
        expect(getYtLanguage()).toBe('');

        stop();
        expect(disconnect).toHaveBeenCalledTimes(1);
    });

    it('debounces guide mutations, ignores page-manager updates, and clears timer on cleanup', () => {
        vi.useFakeTimers();

        let observerCallback: MutationCallback | undefined;
        const observe = vi.fn();
        const disconnect = vi.fn();

        vi.stubGlobal('Element', FakeElement);
        vi.stubGlobal('MutationObserver', class {
            constructor(callback: MutationCallback) {
                observerCallback = callback;
            }
            observe = observe;
            disconnect = disconnect;
        });
        vi.stubGlobal('window', {
            setTimeout: globalThis.setTimeout.bind(globalThis),
            clearTimeout: globalThis.clearTimeout.bind(globalThis)
        });
        vi.stubGlobal('document', {
            body: {},
            documentElement: {}
        });

        const onShouldSync = vi.fn();
        const stop = observeYtGuideMutations(onShouldSync);

        // Mutations under ytd-page-manager are ignored even if marked inside guide
        observerCallback?.(
            [
                {
                    target: new FakeElement({ inPageManager: true, inGuide: true }),
                    addedNodes: []
                } as unknown as MutationRecord
            ],
            {} as MutationObserver
        );
        vi.advanceTimersByTime(300);
        expect(onShouldSync).not.toHaveBeenCalled();

        // Multiple guide mutations within 200ms coalesce into one sync call
        const guideTarget = new FakeElement({ inGuide: true });
        observerCallback?.(
            [{ target: guideTarget, addedNodes: [] } as unknown as MutationRecord],
            {} as MutationObserver
        );
        observerCallback?.(
            [
                {
                    target: new FakeElement(),
                    addedNodes: [new FakeElement({ matchesGuide: true })]
                } as unknown as MutationRecord
            ],
            {} as MutationObserver
        );
        vi.advanceTimersByTime(199);
        expect(onShouldSync).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(onShouldSync).toHaveBeenCalledTimes(1);

        // Pending debounce timer is cancelled on cleanup
        observerCallback?.(
            [
                {
                    target: new FakeElement(),
                    addedNodes: [new FakeElement({ containsGuide: true })]
                } as unknown as MutationRecord
            ],
            {} as MutationObserver
        );
        stop();
        vi.advanceTimersByTime(300);
        expect(onShouldSync).toHaveBeenCalledTimes(1);
        expect(disconnect).toHaveBeenCalledTimes(1);
    });
});
