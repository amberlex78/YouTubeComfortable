import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DeckColumnConfig } from '../src/shared/types';
import * as innertubeClient from '../src/youtube/innertube-client';
import {
    clearChannelVideosCache,
    fetchChannelVideosInitial,
    fetchChannelVideosMore
} from '../src/youtube/channel-videos-service';

vi.mock('../src/youtube/innertube-client', () => ({
    fetchYouTubeInitialPage: vi.fn(),
    postInnerTubeBrowse: vi.fn()
}));

const MOCK_YTCFG = {
    INNERTUBE_API_KEY: 'AIzaTestKey',
    INNERTUBE_CONTEXT: {
        client: {
            clientName: 'WEB',
            clientVersion: '2.20261210.00.00'
        }
    },
    LOGGED_IN: true
};

function makeChannel(id: string): DeckColumnConfig {
    return {
        channelId: id,
        title: `Channel ${id}`,
        handle: `@${id.toLowerCase()}`,
        url: `https://www.youtube.com/channel/${id}`,
        avatar: ''
    };
}

function makeVideosPayload(videoIds: string[], continuationToken = ''): Record<string, unknown> {
    const items: Array<Record<string, unknown>> = videoIds.map((videoId) => ({
        richItemRenderer: {
            content: {
                videoRenderer: {
                    videoId,
                    title: { runs: [{ text: `Video ${videoId}` }] },
                    publishedTimeText: { simpleText: '1 day ago' }
                }
            }
        }
    }));

    if (continuationToken) {
        items.push({
            continuationItemRenderer: {
                continuationEndpoint: {
                    continuationCommand: { token: continuationToken }
                }
            }
        });
    }

    return {
        responseContext: { mainAppWebResponseContext: { loggedOut: false } },
        contents: {
            twoColumnBrowseResultsRenderer: {
                tabs: [
                    {
                        tabRenderer: {
                            selected: true,
                            content: { richGridRenderer: { contents: items } }
                        }
                    }
                ]
            }
        }
    };
}

describe('youtube/channel-videos-service', () => {
    beforeEach(() => {
        vi.stubGlobal('window', { location: { origin: 'https://www.youtube.com' } });
        vi.clearAllMocks();
        clearChannelVideosCache();
    });

    afterEach(() => {
        clearChannelVideosCache();
        vi.unstubAllGlobals();
    });

    it('deduplicates concurrent fetchChannelVideosMore calls for the same continuation', async () => {
        const channel = makeChannel('UC0000000000000000000001');
        vi.mocked(innertubeClient.fetchYouTubeInitialPage).mockResolvedValueOnce({
            ok: true,
            initialData: makeVideosPayload(['vid_1'], 'TOKEN_2'),
            ytcfg: MOCK_YTCFG
        });
        await fetchChannelVideosInitial(channel);

        let resolveMore!: (value: Record<string, unknown> | null) => void;
        vi.mocked(innertubeClient.postInnerTubeBrowse).mockImplementationOnce(
            () => new Promise((resolve) => { resolveMore = resolve; })
        );

        const p1 = fetchChannelVideosMore(channel.channelId);
        const p2 = fetchChannelVideosMore(channel.channelId);
        expect(innertubeClient.postInnerTubeBrowse).toHaveBeenCalledTimes(1);

        resolveMore(makeVideosPayload(['vid_2']));
        const [r1, r2] = await Promise.all([p1, p2]);
        expect(r1.videos.map((v) => v.videoId)).toEqual(['vid_1', 'vid_2']);
        expect(r2.videos.map((v) => v.videoId)).toEqual(['vid_1', 'vid_2']);
    });

    it('prevents an older initial fetch from overwriting cache after forceRefresh', async () => {
        const channel = makeChannel('UC0000000000000000000002');
        let resolveFirst!: (value: innertubeClient.InitialPageFetchResult) => void;
        vi.mocked(innertubeClient.fetchYouTubeInitialPage)
            .mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }))
            .mockResolvedValueOnce({
                ok: true,
                initialData: makeVideosPayload(['fresh_vid']),
                ytcfg: MOCK_YTCFG
            });

        const firstPromise = fetchChannelVideosInitial(channel);
        const refreshed = await fetchChannelVideosInitial(channel, { forceRefresh: true });
        expect(refreshed.videos.map((v) => v.videoId)).toEqual(['fresh_vid']);

        resolveFirst({
            ok: true,
            initialData: makeVideosPayload(['stale_vid']),
            ytcfg: MOCK_YTCFG
        });
        await firstPromise;

        const cached = await fetchChannelVideosInitial(channel);
        expect(cached.videos.map((v) => v.videoId)).toEqual(['fresh_vid']);
    });

    it('returns loggedOut and clears cache when continuation response is signed out', async () => {
        const channel = makeChannel('UC0000000000000000000003');
        vi.mocked(innertubeClient.fetchYouTubeInitialPage).mockResolvedValueOnce({
            ok: true,
            initialData: makeVideosPayload(['vid_1'], 'TOKEN_2'),
            ytcfg: MOCK_YTCFG
        });
        await fetchChannelVideosInitial(channel);

        vi.mocked(innertubeClient.postInnerTubeBrowse).mockResolvedValueOnce({
            responseContext: { mainAppWebResponseContext: { loggedOut: true } }
        });

        const more = await fetchChannelVideosMore(channel.channelId);
        expect(more).toEqual({ status: 'loggedOut', videos: [], hasMore: false });

        // Cache entry was cleared, so a subsequent more call fails without a token.
        const afterClear = await fetchChannelVideosMore(channel.channelId);
        expect(afterClear.status).toBe('error');
    });

    it('evicts the least-recently-used channel entry when exceeding 50 cached channels', async () => {
        vi.mocked(innertubeClient.fetchYouTubeInitialPage).mockImplementation(async (url) => {
            const id = url.split('/channel/')[1]?.replace('/videos', '') ?? 'unknown';
            return {
                ok: true,
                initialData: makeVideosPayload([`v_${id}`]),
                ytcfg: MOCK_YTCFG
            };
        });

        for (let i = 0; i < 51; i++) {
            const id = `UC${String(i).padStart(22, '0')}`;
            await fetchChannelVideosInitial(makeChannel(id));
        }

        const callsBefore = vi.mocked(innertubeClient.fetchYouTubeInitialPage).mock.calls.length;
        // Channel 0 was evicted -> re-fetches.
        await fetchChannelVideosInitial(makeChannel(`UC${'0'.padStart(22, '0')}`));
        expect(vi.mocked(innertubeClient.fetchYouTubeInitialPage).mock.calls.length).toBe(callsBefore + 1);
    });
});
