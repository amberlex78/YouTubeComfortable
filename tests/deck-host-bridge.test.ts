import { afterEach, expect, it, vi } from 'vitest';
import { createDeckHostBridge, DECK_HASH } from '../src/deck/deck-host-bridge';
import { YT_SELECTORS } from '../src/youtube/selectors';
import type { YtNavigationHandlers } from '../src/youtube/spa';

vi.mock('../src/youtube/guide', () => ({ closeOverlayGuideIfNeeded: vi.fn() }));

let navigation: YtNavigationHandlers;
vi.mock('../src/youtube/spa', () => ({
    onYtNavigation: (handlers: YtNavigationHandlers) => { navigation = handlers; },
    isYtDarkTheme: () => false,
    observeYtTheme: vi.fn(),
    observeYtGuideMutations: vi.fn()
}));

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

function setup() {
    vi.useFakeTimers();
    const location = new URL('https://www.youtube.com/@first' + DECK_HASH);
    const frames: Array<() => void> = [];
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => frames.push(callback));
    const container = { appendChild: vi.fn() };
    vi.stubGlobal('window', { location, setTimeout, clearTimeout, scrollTo: vi.fn() });
    vi.stubGlobal('document', {
        documentElement: { dataset: {} },
        addEventListener: vi.fn(),
        createElement: () => ({ attachShadow: () => ({}), toggleAttribute: vi.fn() }),
        querySelector: (selector: string) => {
            if (selector === YT_SELECTORS.pageManagerContainer[0]) return container;
            return null;
        },
        getElementById: () => null
    });
    const bridge = createDeckHostBridge({ navLabel: 'Deck', onMountShadowRoot: vi.fn() });
    bridge.start();
    return { bridge, location, paint: () => frames.splice(0).forEach(callback => callback()) };
}

it('keeps the old channel covered through navigation and intermediate history changes', () => {
    const { bridge, location, paint } = setup();
    navigation.onNavigateStart?.();
    expect(bridge.isPageOpen()).toBe(true);
    location.href = 'https://www.youtube.com/@second';
    navigation.onHistoryStateChange?.();
    paint();
    expect(bridge.isPageOpen()).toBe(true);
    navigation.onNavigateFinish?.();
    paint();
    paint();
    expect(bridge.isPageOpen()).toBe(true);
    navigation.onPageDataUpdated?.();
    paint();
    expect(bridge.isPageOpen()).toBe(true);
    paint();
    expect(bridge.isPageOpen()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
});

it('waits for the first render when page data arrives before navigation finishes', () => {
    const { bridge, location, paint } = setup();
    navigation.onNavigateStart?.();
    location.href = 'https://www.youtube.com/@second';
    navigation.onPageDataUpdated?.();
    paint();
    paint();
    expect(bridge.isPageOpen()).toBe(true);
    navigation.onNavigateFinish?.();
    paint();
    expect(bridge.isPageOpen()).toBe(true);
    paint();
    expect(bridge.isPageOpen()).toBe(false);
});

it('ignores a queued close when another navigation starts and recovers if finish is missing', () => {
    const { bridge, location, paint } = setup();
    navigation.onNavigateStart?.();
    location.hash = '';
    navigation.onPageDataUpdated?.();
    navigation.onNavigateFinish?.();
    paint();
    navigation.onNavigateStart?.();
    paint();
    expect(bridge.isPageOpen()).toBe(true);
    vi.runAllTimers();
    expect(bridge.isPageOpen()).toBe(false);
});

it('still closes immediately on a plain history return from the deck', () => {
    const { bridge, location } = setup();
    location.hash = '';
    navigation.onHistoryStateChange?.();
    expect(bridge.isPageOpen()).toBe(false);
});

it('reveals a finished route after a short grace period without a page-data event', () => {
    const { bridge, location, paint } = setup();
    navigation.onNavigateStart?.();
    location.hash = '';
    navigation.onNavigateFinish?.();
    vi.advanceTimersByTime(400);
    navigation.onNavigateFinish?.();
    paint();
    paint();
    expect(bridge.isPageOpen()).toBe(true);
    vi.advanceTimersByTime(100);
    paint();
    expect(bridge.isPageOpen()).toBe(true);
    paint();
    expect(bridge.isPageOpen()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
});

it('cancels the grace period when another navigation starts or the deck reopens', () => {
    const { bridge, location, paint } = setup();
    navigation.onNavigateStart?.();
    location.hash = '';
    navigation.onNavigateFinish?.();
    navigation.onNavigateStart?.();
    vi.advanceTimersByTime(600);
    paint();
    paint();
    expect(bridge.isPageOpen()).toBe(true);
    navigation.onNavigateFinish?.();
    location.hash = DECK_HASH;
    navigation.onHistoryStateChange?.();
    expect(vi.getTimerCount()).toBe(0);
    paint();
    paint();
    expect(bridge.isPageOpen()).toBe(true);
});

it('accepts data without finish only after the destination route changes', () => {
    const { bridge, location, paint } = setup();
    navigation.onNavigateStart?.();
    location.hash = '';
    navigation.onPageDataUpdated?.();
    vi.advanceTimersByTime(600);
    paint();
    paint();
    expect(bridge.isPageOpen()).toBe(true);
    location.search = '?page=2';
    navigation.onHistoryStateChange?.();
    vi.advanceTimersByTime(500);
    paint();
    paint();
    expect(bridge.isPageOpen()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
});

it('does not close a reopened deck after manual close during navigation', () => {
    const { bridge, location, paint } = setup();
    navigation.onNavigateStart?.();
    location.pathname = '/@second';
    location.hash = '';
    navigation.onPageDataUpdated?.();
    bridge.closeDeckPage();
    location.hash = DECK_HASH;
    navigation.onHistoryStateChange?.();
    navigation.onNavigateFinish?.();
    vi.runAllTimers();
    paint();
    paint();
    expect(bridge.isPageOpen()).toBe(true);
});
