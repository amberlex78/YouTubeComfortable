import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FetchSubscriptionsResult } from '../src/shared/types';
import * as innertubeClient from '../src/youtube/innertube-client';
import {
    fetchSubscriptions,
    getCachedSubscriptions,
    resetSubscriptionsServiceState,
    subscribeSubscriptions,
    unsubscribeFromChannel
} from '../src/youtube/subscriptions-service';

vi.mock('../src/youtube/innertube-client', () => ({
    fetchYouTubeInitialPage: vi.fn(),
    postInnerTubeBrowse: vi.fn(),
    postInnerTubeUnsubscribe: vi.fn()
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

function createInitialChannelsPayload(ids: readonly string[]): Record<string, unknown> {
    return {
        responseContext: {
            mainAppWebResponseContext: {
                loggedOut: false
            }
        },
        contents: {
            sectionListRenderer: {
                contents: ids.map((id) => ({
                    channelRenderer: {
                        channelId: id,
                        title: { simpleText: `Channel ${id}` },
                        navigationEndpoint: {
                            browseEndpoint: {
                                browseId: id,
                                canonicalBaseUrl: `/@${id.toLowerCase()}`
                            }
                        },
                        subscribeButton: {
                            subscribeButtonRenderer: {
                                onUnsubscribeEndpoints: [
                                    {
                                        unsubscribeEndpoint: {
                                            channelIds: [id],
                                            params: `PARAMS_${id}`
                                        }
                                    }
                                ]
                            }
                        }
                    }
                }))
            }
        }
    };
}

describe('youtube/subscriptions-service', () => {
    beforeEach(() => {
        vi.stubGlobal('window', {
            location: {
                origin: 'https://www.youtube.com'
            }
        });
        vi.clearAllMocks();
        resetSubscriptionsServiceState();
    });

    afterEach(() => {
        resetSubscriptionsServiceState();
        vi.unstubAllGlobals();
    });

    it('loads subscriptions, caches result, notifies subscribers, and unsubscribes via a single POST', async () => {
        vi.mocked(innertubeClient.fetchYouTubeInitialPage).mockResolvedValueOnce({
            ok: true,
            initialData: createInitialChannelsPayload(['UC_ONE', 'UC_TWO']),
            ytcfg: MOCK_YTCFG
        });

        vi.mocked(innertubeClient.postInnerTubeUnsubscribe).mockResolvedValueOnce({
            actions: [
                {
                    updateSubscribeButtonAction: {
                        channelId: 'UC_ONE',
                        subscribed: false
                    }
                }
            ]
        });

        const notifications: string[][] = [];
        const unsub = subscribeSubscriptions((snapshot: FetchSubscriptionsResult) => {
            notifications.push(snapshot.channels.map((ch) => ch.channelId));
        });

        const loaded = await fetchSubscriptions();
        expect(loaded.channels.map((ch) => ch.channelId)).toEqual(['UC_ONE', 'UC_TWO']);
        expect(notifications).toEqual([['UC_ONE', 'UC_TWO']]);

        const unsubResult = await unsubscribeFromChannel('UC_ONE');
        expect(unsubResult).toEqual({ ok: true, channelId: 'UC_ONE' });

        expect(innertubeClient.fetchYouTubeInitialPage).toHaveBeenCalledTimes(1);
        expect(innertubeClient.postInnerTubeUnsubscribe).toHaveBeenCalledTimes(1);
        expect(innertubeClient.postInnerTubeUnsubscribe).toHaveBeenCalledWith(
            {
                channelIds: ['UC_ONE'],
                params: 'PARAMS_UC_ONE'
            },
            MOCK_YTCFG
        );

        expect(notifications).toEqual([['UC_ONE', 'UC_TWO'], ['UC_TWO']]);
        expect(getCachedSubscriptions()?.channels.map((ch) => ch.channelId)).toEqual(['UC_TWO']);

        unsub();
    });

    it('deduplicates concurrent unsubscribes for the same channel and runs distinct unsubscribes sequentially', async () => {
        vi.mocked(innertubeClient.fetchYouTubeInitialPage).mockResolvedValueOnce({
            ok: true,
            initialData: createInitialChannelsPayload(['UC_A', 'UC_B']),
            ytcfg: MOCK_YTCFG
        });
        await fetchSubscriptions();

        const callOrder: string[] = [];
        let resolveFirstPost!: (val: Record<string, unknown>) => void;

        vi.mocked(innertubeClient.postInnerTubeUnsubscribe)
            .mockImplementationOnce((body) => {
                callOrder.push(`start:${String((body.channelIds as string[])[0])}`);
                return new Promise<Record<string, unknown>>((resolve) => {
                    resolveFirstPost = (val) => {
                        callOrder.push('end:UC_A');
                        resolve(val);
                    };
                });
            })
            .mockImplementationOnce(async (body) => {
                const id = String((body.channelIds as string[])[0]);
                callOrder.push(`start:${id}`);
                callOrder.push(`end:${id}`);
                return {
                    actions: [
                        {
                            updateSubscribeButtonAction: {
                                channelId: id,
                                subscribed: false
                            }
                        }
                    ]
                };
            });

        const pA1 = unsubscribeFromChannel('UC_A');
        const pA2 = unsubscribeFromChannel('UC_A');
        const pB = unsubscribeFromChannel('UC_B');

        expect(pA1).toBe(pA2);

        await Promise.resolve();
        expect(callOrder).toEqual(['start:UC_A']);

        resolveFirstPost({
            actions: [
                {
                    updateSubscribeButtonAction: {
                        channelId: 'UC_A',
                        subscribed: false
                    }
                }
            ]
        });

        const [resA1, resA2, resB] = await Promise.all([pA1, pA2, pB]);
        expect(resA1).toEqual({ ok: true, channelId: 'UC_A' });
        expect(resA2).toEqual({ ok: true, channelId: 'UC_A' });
        expect(resB).toEqual({ ok: true, channelId: 'UC_B' });
        expect(innertubeClient.postInnerTubeUnsubscribe).toHaveBeenCalledTimes(2);
        expect(callOrder).toEqual(['start:UC_A', 'end:UC_A', 'start:UC_B', 'end:UC_B']);
        expect(getCachedSubscriptions()?.channels).toEqual([]);
    });

    it('discards stale fetchSubscriptions results started before an unsubscribe mutation', async () => {
        vi.mocked(innertubeClient.fetchYouTubeInitialPage).mockResolvedValueOnce({
            ok: true,
            initialData: createInitialChannelsPayload(['UC_KEEP', 'UC_DROP']),
            ytcfg: MOCK_YTCFG
        });
        await fetchSubscriptions();

        let resolveStaleRead!: (val: innertubeClient.InitialPageFetchResult) => void;
        vi.mocked(innertubeClient.fetchYouTubeInitialPage).mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    resolveStaleRead = resolve;
                })
        );

        const staleRefreshPromise = fetchSubscriptions({ forceRefresh: true });

        vi.mocked(innertubeClient.postInnerTubeUnsubscribe).mockResolvedValueOnce({
            actions: [
                {
                    updateSubscribeButtonAction: {
                        channelId: 'UC_DROP',
                        subscribed: false
                    }
                }
            ]
        });

        const unsubRes = await unsubscribeFromChannel('UC_DROP');
        expect(unsubRes.ok).toBe(true);

        // Stale read started before mutation resolves with old list containing UC_DROP
        resolveStaleRead({
            ok: true,
            initialData: createInitialChannelsPayload(['UC_KEEP', 'UC_DROP']),
            ytcfg: MOCK_YTCFG
        });

        const refreshResult = await staleRefreshPromise;
        expect(refreshResult.channels.map((ch) => ch.channelId)).toEqual(['UC_KEEP']);
        expect(getCachedSubscriptions()?.channels.map((ch) => ch.channelId)).toEqual(['UC_KEEP']);
    });

    it('keeps channel in cache when unsubscribe response is not confirmed', async () => {
        vi.mocked(innertubeClient.fetchYouTubeInitialPage).mockResolvedValueOnce({
            ok: true,
            initialData: createInitialChannelsPayload(['UC_STAY']),
            ytcfg: MOCK_YTCFG
        });
        await fetchSubscriptions();

        vi.mocked(innertubeClient.postInnerTubeUnsubscribe).mockResolvedValueOnce({
            actions: [
                {
                    updateSubscribeButtonAction: {
                        channelId: 'UC_STAY',
                        subscribed: true
                    }
                }
            ]
        });

        const res = await unsubscribeFromChannel('UC_STAY');
        expect(res).toEqual({
            ok: false,
            channelId: 'UC_STAY',
            reason: 'unconfirmed'
        });
        expect(getCachedSubscriptions()?.channels.map((ch) => ch.channelId)).toEqual(['UC_STAY']);
    });
});
