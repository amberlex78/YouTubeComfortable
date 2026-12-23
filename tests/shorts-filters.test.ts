import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { syncShortsDomMarkers } from '../src/youtube/shorts-filters';

afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
});

class FakeElement {
    readonly attrs = new Map<string, string>();
    constructor(
        public readonly tag: string,
        public textContent: string | null = '',
        private readonly childrenBySelector: Record<string, FakeElement | null> = {}
    ) {}

    querySelector(selector: string): FakeElement | null {
        for (const part of selector.split(',').map((s) => s.trim())) {
            if (part in this.childrenBySelector) {
                return this.childrenBySelector[part];
            }
        }
        return null;
    }

    hasAttribute(name: string): boolean {
        return this.attrs.has(name);
    }

    setAttribute(name: string, value: string): void {
        this.attrs.set(name, value);
    }

    removeAttribute(name: string): void {
        this.attrs.delete(name);
    }
}

describe('Shorts DOM markers and redirect controller', () => {
    it('marks only exact "Shorts" filter chips and mobile Shorts badges without touching "Running shorts" chips', () => {
        const shortsChip = new FakeElement('chip-view-model', '', {
            '.ytChipShapeChip': new FakeElement('div', '  Shorts  ')
        });
        const topicChip = new FakeElement('chip-view-model', '', {
            '.ytChipShapeChip': new FakeElement('div', 'Running shorts')
        });
        const reusedChip = new FakeElement('yt-chip-cloud-chip-renderer', '', {
            '#text': new FakeElement('yt-formatted-string', 'Videos')
        });
        reusedChip.setAttribute('data-ytc-shorts-chip', '');

        const mobileBadge = new FakeElement('ytm-thumbnail-overlay-time-status-renderer');

        const root = {
            querySelectorAll(selector: string): FakeElement[] {
                if (selector === 'chip-view-model') return [shortsChip, topicChip];
                if (selector === 'yt-chip-cloud-chip-renderer') return [reusedChip];
                if (selector === 'ytm-thumbnail-overlay-time-status-renderer[data-style="SHORTS"]') {
                    return [mobileBadge];
                }
                return [];
            }
        } as unknown as ParentNode;

        syncShortsDomMarkers(root);

        expect(shortsChip.hasAttribute('data-ytc-shorts-chip')).toBe(true);
        expect(topicChip.hasAttribute('data-ytc-shorts-chip')).toBe(false);
        expect(reusedChip.hasAttribute('data-ytc-shorts-chip')).toBe(false);
        expect(mobileBadge.hasAttribute('data-ytc-shorts-badge')).toBe(true);
    });

    it('redirects channel Shorts tab straight to channel root once and refuses to loop on bounce-back', async () => {
        const storage = new Map<string, string>();
        const replace = vi.fn();
        const winListeners = new Map<string, Array<() => void>>();
        const locationState = { pathname: '/@Example/shorts' };

        vi.stubGlobal('chrome', {
            storage: {
                local: {
                    get: async () => ({}),
                    set: async () => undefined
                },
                onChanged: { addListener: vi.fn(), removeListener: vi.fn() }
            }
        });

        vi.stubGlobal('MutationObserver', class {
            observe(): void {}
            disconnect(): void {}
        });

        const docRoot = {
            dataset: {} as Record<string, string>,
            getAttribute: () => 'uk',
            hasAttribute: () => false
        };

        vi.stubGlobal('document', {
            readyState: 'complete',
            documentElement: docRoot,
            querySelectorAll: () => [],
            addEventListener: vi.fn(),
            removeEventListener: vi.fn()
        });

        vi.stubGlobal('window', {
            location: {
                get pathname() {
                    return locationState.pathname;
                },
                replace
            },
            sessionStorage: {
                getItem: (key: string) => storage.get(key) ?? null,
                setItem: (key: string, val: string) => {
                    storage.set(key, val);
                }
            },
            addEventListener: (type: string, cb: () => void) => {
                const list = winListeners.get(type) ?? [];
                list.push(cb);
                winListeners.set(type, list);
            },
            removeEventListener: vi.fn(),
            requestAnimationFrame: (cb: FrameRequestCallback) => {
                cb(0);
                return 1;
            },
            cancelAnimationFrame: vi.fn()
        });

        const { initContentController, redirectChannelShortsIfNeeded } = await import(
            '../src/content/content-controller'
        );

        initContentController();
        await Promise.resolve();
        await Promise.resolve();

        expect(replace).toHaveBeenCalledTimes(1);
        expect(replace).toHaveBeenLastCalledWith('/@Example');

        // Back-to-back SPA events while unload is in flight do not re-trigger redirect
        for (const cb of winListeners.get('yt-page-data-updated') ?? []) cb();
        for (const cb of winListeners.get('yt-navigate-finish') ?? []) cb();
        expect(redirectChannelShortsIfNeeded()).toBe(false);
        expect(replace).toHaveBeenCalledTimes(1);

        // If YouTube bounces /@Example right back to /@Example/shorts within 4 s, the guard prevents a loop
        locationState.pathname = '/@Example';
        for (const cb of winListeners.get('yt-navigate-finish') ?? []) cb();

        locationState.pathname = '/@Example/shorts';
        for (const cb of winListeners.get('yt-navigate-finish') ?? []) cb();

        expect(replace).toHaveBeenCalledTimes(1);
    });

    it('keeps Watch History and active Shorts player containers exempted in filters.css', () => {
        const css = readFileSync(new URL('../src/content/filters.css', import.meta.url), 'utf8');

        expect(css).toContain('ytd-browse[page-subtype="history"] *');
        expect(css).toContain('[tab-identifier="FEhistory"] *');
        expect(css).toContain('html[data-ytc-page="history"] ytm-browse *');
        expect(css).toContain('ytd-shorts');
        expect(css).toContain('ytm-shorts');
        expect(css).toContain('ytd-playlist-video-renderer');
        expect(css).toContain('ytd-playlist-panel-video-renderer');
        expect(css).toContain('ytm-shorts-lockup-view-model-v2');
    });
});
