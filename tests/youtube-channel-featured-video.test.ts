import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { setChannelFeaturedVideoHidden } from '../src/youtube/channel-featured-video';
import { YT_SELECTORS } from '../src/youtube/selectors';

afterEach(() => {
    vi.unstubAllGlobals();
});

it('hides the same channel components that the playback filter recognizes, independent of navigation', () => {
    const css = readFileSync(new URL('../src/content/filters.css', import.meta.url), 'utf8');
    const rule = css.match(/html\[data-ytc-hide-channel-featured-video="on"\]\s+:is\(([^)]+)\)\s*\{([^}]+)\}/);
    expect(rule?.[1].split(',').map(selector => selector.trim()).sort())
        .toEqual([...YT_SELECTORS.channelFeaturedVideo].sort());
    expect(rule?.[2]).toMatch(/display:\s*none\s*!important/);
});

it('pauses only featured videos, including an active player reused as a trailer', () => {
    class Video {
        paused = false;
        pause = vi.fn();
        constructor(public container: string) {}
        closest(selector: string) {
            return selector === this.container ? this : null;
        }
    }
    const trailer = new Video('ytd-channel-video-player-renderer');
    const player = new Video('ytd-watch-flexy');
    const listeners = new Map<string, (event: { target: Video }) => void>();
    vi.stubGlobal('HTMLVideoElement', Video);
    vi.stubGlobal('document', {
        querySelectorAll: () => [trailer, player],
        addEventListener: (type: string, listener: (event: { target: Video }) => void) => listeners.set(type, listener),
        removeEventListener: (type: string) => listeners.delete(type)
    });

    setChannelFeaturedVideoHidden(true);
    expect(trailer.pause).toHaveBeenCalledOnce();
    listeners.get('play')?.({ target: trailer });
    expect(trailer.pause).toHaveBeenCalledTimes(2);
    listeners.get('timeupdate')?.({ target: player });
    expect(player.pause).not.toHaveBeenCalled();

    player.container = '[context*="CHANNEL_TRAILER"]';
    listeners.get('timeupdate')?.({ target: player });
    expect(player.pause).toHaveBeenCalledOnce();
    player.container = 'ytd-watch-flexy';
    listeners.get('play')?.({ target: player });
    expect(player.pause).toHaveBeenCalledOnce();

    setChannelFeaturedVideoHidden(false);
    expect(listeners.size).toBe(0);
});
