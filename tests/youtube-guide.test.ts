import { afterEach, expect, it, vi } from 'vitest';
import { getGuideChannelPath, navigateFromGuide, readGuideChannelActivity } from '../src/youtube/guide';

const origin = 'https://www.youtube.com';
const homeSelector = 'a[href="/"], a[href^="/?"]';
const subscriptionsSelector = 'a[href="/feed/channels"], a[href^="/feed/channels?"]';
const entrySelector = ':is(ytd-guide-entry-renderer, yt-list-item-view-model)';

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

it('reads separate new-content and live markers from native subscriptions only', () => {
    const primary = {
        querySelector: (selector: string) => selector === homeSelector ? {} : null,
        querySelectorAll: vi.fn()
    };
    const subscriptions = {
        querySelector: (selector: string) => selector === subscriptionsSelector ? {} : null,
        querySelectorAll: (selector: string) => {
            if (selector === `${entrySelector}[line-end-style="dot"] a[href]`) {
                return [new URL('/channel/UCnew', origin)];
            }
            if (selector === `${entrySelector}[line-end-style="badge"] a[href]`) {
                return [
                    new URL('/channel/UClive', origin),
                    new URL('/@LiveChannel', origin),
                    new URL('https://example.com/channel/UCexternal')
                ];
            }
            return [];
        }
    };
    vi.stubGlobal('window', { location: { origin } });
    vi.stubGlobal('document', {
        querySelector: () => ({ children: [primary, subscriptions] })
    });

    expect(readGuideChannelActivity()).toEqual({
        newContent: { channelIds: new Set(['UCnew']), handles: new Set() },
        live: { channelIds: new Set(['UClive']), handles: new Set(['@livechannel']) }
    });
    expect(primary.querySelectorAll).not.toHaveBeenCalled();
});

it('returns empty markers while the native guide is missing', () => {
    vi.stubGlobal('document', { querySelector: () => null });

    expect(readGuideChannelActivity()).toEqual({
        newContent: { channelIds: new Set(), handles: new Set() },
        live: { channelIds: new Set(), handles: new Set() }
    });
});

const channelId = 'UCabcdefghijklmnopqrstuv';
const channelPath = '/@example';

it('uses the canonical YouTube path and falls back to the channel ID for unrelated URLs', () => {
    vi.stubGlobal('window', { location: { origin } });

    expect(getGuideChannelPath({ channelId, url: `${origin}${channelPath}/videos` })).toBe(channelPath);
    for (const url of ['', 'https://example.com/@example', '/feed/channels', '/channel/other']) {
        expect(getGuideChannelPath({ channelId, url })).toBe(`/channel/${channelId}`);
    }
});

it.each([channelPath, `/channel/${channelId}`])('uses the channel link path %s for SPA navigation', (path) => {
    vi.useFakeTimers();
    const browser = Object.assign(new EventTarget(), {
        location: { href: origin, assign: vi.fn() },
        setTimeout,
        clearTimeout
    });
    const dispatchEvent = vi.fn(() => browser.dispatchEvent(new Event('yt-navigate-start')));
    vi.stubGlobal('window', browser);
    vi.stubGlobal('document', { querySelector: () => ({ dispatchEvent }) });
    const click = Object.assign(new Event('click', { cancelable: true }), { button: 0 });
    const modifiedClick = Object.assign(new Event('click', { cancelable: true }), { button: 0, ctrlKey: true });

    navigateFromGuide(modifiedClick as MouseEvent, channelId, path);
    expect(dispatchEvent).not.toHaveBeenCalled();
    expect(modifiedClick.defaultPrevented).toBe(false);

    navigateFromGuide(click as MouseEvent, channelId, path);
    expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({
        type: 'yt-navigate',
        detail: {
            endpoint: {
                browseEndpoint: { browseId: channelId, canonicalBaseUrl: path },
                commandMetadata: { webCommandMetadata: {
                    url: path, webPageType: 'WEB_PAGE_TYPE_CHANNEL',
                    rootVe: 3611, apiUrl: '/youtubei/v1/browse'
                } }
            }
        }
    }));
    expect(click.defaultPrevented).toBe(true);
    vi.runAllTimers();
    expect(browser.location.assign).not.toHaveBeenCalled();
});
