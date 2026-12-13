import { afterEach, expect, it, vi } from 'vitest';
import { readGuideChannelActivity } from '../src/youtube/guide';

const origin = 'https://www.youtube.com';
const homeSelector = 'a[href="/"], a[href^="/?"]';
const subscriptionsSelector = 'a[href="/feed/channels"], a[href^="/feed/channels?"]';
const entrySelector = ':is(ytd-guide-entry-renderer, yt-list-item-view-model)';

afterEach(() => vi.unstubAllGlobals());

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
