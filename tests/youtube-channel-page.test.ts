import { afterEach, expect, it, vi } from 'vitest';
import { observeYouTubeChannelPage } from '../src/youtube/channel-page';
import { fetchYouTubeInitialPage } from '../src/youtube/innertube-client';
import { getCachedSubscriptions } from '../src/youtube/subscriptions-service';

vi.mock('../src/youtube/innertube-client', () => ({ fetchYouTubeInitialPage: vi.fn() }));
vi.mock('../src/youtube/session', () => ({ isYtSignedOut: () => false, SIGNED_OUT_ATTRIBUTE: 'data-ytc-signed-out' }));
vi.mock('../src/youtube/subscriptions-service', () => ({ getCachedSubscriptions: vi.fn() }));

const id = 'UC33Tc4FCgd_to314_b2hNTg';
const origin = 'https://www.youtube.com';

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
});

function openChannel(pathname: string) {
    vi.useFakeTimers();
    const location = { origin, pathname };
    vi.stubGlobal('location', location);
    vi.stubGlobal('window', Object.assign(new EventTarget(), { location, setTimeout, clearTimeout }));
    vi.stubGlobal('MutationObserver', class {
        disconnect() {}
        observe() {}
    });
    const actions = { children: [{}], getClientRects: () => [{}], querySelectorAll: () => [] };
    const browse = { getClientRects: () => [{}], querySelectorAll: () => [actions] };
    vi.stubGlobal('document', { documentElement: { dataset: {} }, querySelectorAll: () => [browse] });
    const onChange = vi.fn();
    observeYouTubeChannelPage(onChange);
    return onChange;
}

it('uses the cached channel ID for a subscription handle without fetching HTML', async () => {
    vi.mocked(getCachedSubscriptions).mockReturnValue({
        channels: [{ id, channelId: id, url: origin + '/@TubeGuruji', handle: '@TubeGuruji',
            title: 'TubeGuruji', subscribers: '', avatar: '' }],
        loggedOut: false, truncated: false, unrecognizedFormat: false
    });
    const onChange = openChannel('/@tubeguruji');
    await vi.runAllTimersAsync();

    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ channelId: id, loading: false }));
    expect(fetchYouTubeInitialPage).not.toHaveBeenCalled();
});

it('fetches the canonical channel ID once for a handle missing from the cache', async () => {
    vi.mocked(getCachedSubscriptions).mockReturnValue(null);
    vi.mocked(fetchYouTubeInitialPage).mockResolvedValue({
        ok: true, initialData: { metadata: { channelMetadataRenderer: { externalId: id } } }, ytcfg: {}
    });
    const onChange = openChannel('/@unknown');
    await vi.runAllTimersAsync();

    expect(fetchYouTubeInitialPage).toHaveBeenCalledExactlyOnceWith('/@unknown');
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ channelId: id, loading: false }));
});

it('ignores laid-out channel actions under the deck until the channel is revealed', async () => {
    const onChange = openChannel('/channel/' + id);
    document.documentElement.dataset.ytcDeckPage = 'open';
    await vi.runAllTimersAsync();
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(fetchYouTubeInitialPage).not.toHaveBeenCalled();

    delete document.documentElement.dataset.ytcDeckPage;
    window.dispatchEvent(new Event('yt-navigate-finish'));
    await vi.runAllTimersAsync();
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ channelId: id }));
});

it('recovers if yt-navigate-start is never followed by yt-navigate-finish', async () => {
    const onChange = openChannel('/channel/' + id);
    await vi.runAllTimersAsync();
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ channelId: id }));

    window.dispatchEvent(new Event('yt-navigate-start'));
    expect(onChange).toHaveBeenLastCalledWith(null);

    await vi.advanceTimersByTimeAsync(10_100);
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ channelId: id }));
});

it('re-resolves channel ID from subscriptions cache after an initial HTML fetch failure', async () => {
    vi.mocked(getCachedSubscriptions).mockReturnValue(null);
    vi.mocked(fetchYouTubeInitialPage).mockResolvedValue({ ok: false, errorMessage: 'HTTP 500' });

    const onChange = openChannel('/@recovered');
    await vi.runAllTimersAsync();
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ channelId: '', loading: false }));

    vi.mocked(getCachedSubscriptions).mockReturnValue({
        channels: [{ id, channelId: id, url: origin + '/@recovered', handle: '@recovered',
            title: 'Recovered', subscribers: '', avatar: '' }],
        loggedOut: false, truncated: false, unrecognizedFormat: false
    });
    window.dispatchEvent(new Event('yt-page-data-updated'));
    await vi.runAllTimersAsync();
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ channelId: id, loading: false }));
});
