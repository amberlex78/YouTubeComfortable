import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DeckState } from '../src/shared/types';
import type { YouTubeChannelPage } from '../src/youtube/channel-page';

afterEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

class FakeDomElement {
    className = '';
    title = '';
    lang = '';
    textContent = '';
    innerHTML = '';
    type = '';
    attributes = new Map<string, string>();
    children: FakeDomElement[] = [];
    private readonly classes = new Set<string>();
    private readonly listeners = new Map<string, Array<() => void>>();

    constructor(public readonly tagName = 'DIV') {}

    get lastElementChild(): FakeDomElement | null {
        return this.children[this.children.length - 1] ?? null;
    }

    get firstElementChild(): FakeDomElement | null {
        return this.children[0] ?? null;
    }

    get classList() {
        return {
            contains: (name: string) => this.classes.has(name),
            toggle: (name: string, force?: boolean) => {
                const next = force ?? !this.classes.has(name);
                if (next) this.classes.add(name);
                else this.classes.delete(name);
                return next;
            }
        };
    }

    setAttribute(name: string, value: string): void {
        this.attributes.set(name, value);
    }

    removeAttribute(name: string): void {
        this.attributes.delete(name);
    }

    toggleAttribute(name: string, force?: boolean): boolean {
        const next = force ?? !this.attributes.has(name);
        if (next) this.attributes.set(name, '');
        else this.attributes.delete(name);
        return next;
    }

    append(...nodes: FakeDomElement[]): void {
        this.children.push(...nodes);
    }

    remove(): void {
        // no-op in stub
    }

    cloneNode(): FakeDomElement {
        return new FakeDomElement(this.tagName);
    }

    attachShadow(): FakeDomElement {
        return new FakeDomElement('SHADOW');
    }

    addEventListener(type: string, listener: () => void): void {
        const list = this.listeners.get(type) ?? [];
        list.push(listener);
        this.listeners.set(type, list);
    }
}

async function flushPromises(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
}

describe('initChannelPageGroups', () => {
    it('removes channel from both columns and groups on confirmed unsubscribe and cleans up on navigation away', async () => {
        const body = new FakeDomElement('BODY');
        const createdHosts: FakeDomElement[] = [];
        vi.stubGlobal('document', {
            body,
            createElement: (tag: string) => {
                const el = new FakeDomElement(tag.toUpperCase());
                createdHosts.push(el);
                return el;
            }
        });

        let channelPageCallback: ((page: YouTubeChannelPage | null) => void) | undefined;
        let themeCallback: ((dark: boolean) => void) | undefined;
        let deckState: DeckState = {
            columns: [
                {
                    channelId: 'UC1234567890123456789012',
                    title: 'Alpha',
                    handle: '@alpha',
                    avatar: '',
                    url: 'https://www.youtube.com/channel/UC1234567890123456789012'
                }
            ],
            groups: [
                {
                    id: 'g1',
                    name: 'Tech',
                    channelIds: ['UC1234567890123456789012']
                }
            ]
        };

        const confirmSubscriptionChange = vi.fn(async () => true);
        const mutateDeckState = vi.fn(async (mutator: (state: DeckState) => DeckState) => {
            deckState = mutator(deckState);
            return deckState;
        });
        const popoverClose = vi.fn();

        vi.doMock('../src/deck/deck-shadow.css', () => ({ default: '' }));
        vi.doMock('../src/shared/storage', () => ({
            loadDeckState: vi.fn(async () => deckState),
            mutateDeckState,
            subscribeDeckState: vi.fn(() => () => undefined)
        }));
        vi.doMock('../src/youtube/channel-page', () => ({
            observeYouTubeChannelPage: vi.fn((cb: (page: YouTubeChannelPage | null) => void) => {
                channelPageCallback = cb;
                return () => undefined;
            })
        }));
        vi.doMock('../src/youtube/spa', () => ({
            getYtLanguage: vi.fn(() => 'en'),
            isYtDarkTheme: vi.fn(() => true),
            observeYtTheme: vi.fn((cb: (dark: boolean) => void) => {
                themeCallback = cb;
                return () => undefined;
            })
        }));
        vi.doMock('../src/youtube/subscriptions-service', () => ({
            confirmSubscriptionChange
        }));
        vi.doMock('../src/deck/ui/anchored-popover', () => ({
            createAnchoredPopover: vi.fn(() => ({
                element: new FakeDomElement('DIV'),
                open: vi.fn(),
                close: popoverClose,
                refresh: vi.fn(),
                reposition: vi.fn()
            }))
        }));

        const { initChannelPageGroups } = await import('../src/deck/channel-page-groups');
        initChannelPageGroups();
        await flushPromises();

        // Dark theme attribute is synced to both hosts
        const host = createdHosts.find((el) => el.attributes.has('data-ytc-channel-groups'))!;
        expect(host.attributes.has('data-ytc-dark')).toBe(true);
        themeCallback?.(false);
        expect(host.attributes.has('data-ytc-dark')).toBe(false);

        const row = new FakeDomElement('DIV');
        const actions = new FakeDomElement('DIV');
        const resolveChannelId = Promise.resolve('UC1234567890123456789012');

        // Enter subscribed channel page
        channelPageCallback?.({
            row: row as unknown as HTMLElement,
            actions: actions as unknown as HTMLElement,
            channelId: 'UC1234567890123456789012',
            loading: false,
            subscribed: true,
            resolveChannelId
        });
        expect(row.attributes.has('data-ytc-channel-actions')).toBe(true);
        expect(confirmSubscriptionChange).not.toHaveBeenCalled();

        // User unsubscribes on the same channel page
        channelPageCallback?.({
            row: row as unknown as HTMLElement,
            actions: actions as unknown as HTMLElement,
            channelId: 'UC1234567890123456789012',
            loading: false,
            subscribed: false,
            resolveChannelId
        });
        await flushPromises();

        expect(confirmSubscriptionChange).toHaveBeenCalledWith(
            'UC1234567890123456789012',
            false,
            expect.any(Function)
        );
        expect(mutateDeckState).toHaveBeenCalledTimes(1);
        expect(deckState.columns).toEqual([]);
        expect(deckState.groups[0].channelIds).toEqual([]);

        // Leaving the channel page removes attribute and closes popover
        channelPageCallback?.(null);
        expect(row.attributes.has('data-ytc-channel-actions')).toBe(false);
        expect(popoverClose).toHaveBeenCalledTimes(1);
    });
});
