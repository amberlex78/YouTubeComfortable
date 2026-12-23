import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FetchSubscriptionsResult } from '../src/shared/types';
import * as innertubeClient from '../src/youtube/innertube-client';
import { isYtSignedOut } from '../src/youtube/session';
import {
    confirmSubscriptionChange,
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
vi.mock('../src/youtube/session', () => ({ isYtSignedOut: vi.fn(() => false) }));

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
        vi.mocked(isYtSignedOut).mockReturnValue(false);
        resetSubscriptionsServiceState();
    });

    afterEach(() => {
        resetSubscriptionsServiceState();
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it.each([true, false])('shares a single refresh when the list already reflects the change (%s)', async (subscribed) => {
        const load = vi.mocked(innertubeClient.fetchYouTubeInitialPage);
        load.mockResolvedValueOnce({
            ok: true,
            initialData: createInitialChannelsPayload(subscribed ? ['UC_OTHER', 'UC_NEW'] : ['UC_OTHER']),
            ytcfg: MOCK_YTCFG
        });
        const listener = vi.fn();
        subscribeSubscriptions(listener);
        const confirmation = confirmSubscriptionChange('UC_NEW', subscribed, () => true);
        const secondConfirmation = confirmSubscriptionChange('UC_NEW', subscribed, () => true);
        const result = await fetchSubscriptions();

        await expect(confirmation).resolves.toBe(true);
        await expect(secondConfirmation).resolves.toBe(true);
        expect(listener).toHaveBeenCalledExactlyOnceWith(result);
        expect(load).toHaveBeenCalledTimes(1);
    });

    it.each([true, false])('publishes native subscription changes after a stale response (%s)', async (subscribed) => {
        vi.useFakeTimers();
        const load = vi.mocked(innertubeClient.fetchYouTubeInitialPage);
        for (const present of [!subscribed, subscribed]) {
            load.mockResolvedValueOnce({
                ok: true, initialData: createInitialChannelsPayload(present ? ['UC_OTHER', 'UC_NEW'] : ['UC_OTHER']),
                ytcfg: MOCK_YTCFG
            });
        }
        const listener = vi.fn();
        subscribeSubscriptions(listener);
        const confirmation = confirmSubscriptionChange('UC_NEW', subscribed, () => true);
        await vi.runAllTimersAsync();
        expect(await confirmation).toBe(true);
        expect(load).toHaveBeenCalledTimes(2);
        expect(listener).toHaveBeenLastCalledWith(getCachedSubscriptions());
        expect((await fetchSubscriptions()).channels.some(channel => channel.channelId === 'UC_NEW')).toBe(subscribed);
    });

    it('ignores an unsubscribe superseded while loading', async () => {
        vi.mocked(innertubeClient.fetchYouTubeInitialPage).mockResolvedValueOnce({
            ok: true, initialData: createInitialChannelsPayload(['UC_OTHER']), ytcfg: MOCK_YTCFG
        });
        let current = true;
        const confirmation = confirmSubscriptionChange('UC_NEW', false, () => current);
        current = false;
        expect(await confirmation).toBe(false);
    });

    it('blocks guest reads and clears the previous session cache without fetching', async () => {
        const load = vi.mocked(innertubeClient.fetchYouTubeInitialPage);
        load.mockResolvedValueOnce({
            ok: true,
            initialData: createInitialChannelsPayload(['UC_PREVIOUS']),
            ytcfg: MOCK_YTCFG
        });
        await expect(fetchSubscriptions()).resolves.toMatchObject({ loggedOut: false });
        expect(getCachedSubscriptions()?.channels).toHaveLength(1);

        vi.mocked(isYtSignedOut).mockReturnValue(true);
        await expect(fetchSubscriptions({ forceRefresh: true })).resolves.toMatchObject({
            channels: [],
            loggedOut: true
        });
        expect(getCachedSubscriptions()).toBeNull();
        expect(load).toHaveBeenCalledTimes(1);
        vi.mocked(isYtSignedOut).mockReturnValue(false);
        expect(getCachedSubscriptions()).toBeNull();
    });

    it('discards channel data and progress from a response marked logged out', async () => {
        vi.mocked(innertubeClient.fetchYouTubeInitialPage).mockResolvedValueOnce({
            ok: true,
            initialData: createInitialChannelsPayload(['UC_PREVIOUS']),
            ytcfg: { ...MOCK_YTCFG, LOGGED_IN: false }
        });
        const onProgress = vi.fn();
        await expect(fetchSubscriptions({ onProgress })).resolves.toMatchObject({
            channels: [],
            loggedOut: true
        });
        expect(onProgress).not.toHaveBeenCalled();
        expect(getCachedSubscriptions()).toBeNull();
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

    it('prevents an older load from overwriting cache after forceRefresh', async () => {
        let resolveStale!: (value: innertubeClient.InitialPageFetchResult) => void;
        vi.mocked(innertubeClient.fetchYouTubeInitialPage)
            .mockImplementationOnce(() => new Promise((resolve) => { resolveStale = resolve; }))
            .mockResolvedValueOnce({
                ok: true,
                initialData: createInitialChannelsPayload(['UC_FRESH']),
                ytcfg: MOCK_YTCFG
            });

        const stalePromise = fetchSubscriptions();
        const freshResult = await fetchSubscriptions({ forceRefresh: true });
        expect(freshResult.channels.map((ch) => ch.channelId)).toEqual(['UC_FRESH']);

        resolveStale({
            ok: true,
            initialData: createInitialChannelsPayload(['UC_STALE']),
            ytcfg: MOCK_YTCFG
        });
        const staleSettled = await stalePromise;
        expect(staleSettled.channels.map((ch) => ch.channelId)).toEqual(['UC_FRESH']);
        expect(getCachedSubscriptions()?.channels.map((ch) => ch.channelId)).toEqual(['UC_FRESH']);
    });

    it('returns unrecognizedFormat instead of throwing when initialData is missing', async () => {
        vi.mocked(innertubeClient.fetchYouTubeInitialPage).mockResolvedValueOnce({
            ok: true,
            initialData: null,
            ytcfg: MOCK_YTCFG
        });

        const result = await fetchSubscriptions();
        expect(result).toEqual({
            channels: [],
            loggedOut: false,
            truncated: false,
            unrecognizedFormat: true
        });
        expect(getCachedSubscriptions()).toBeNull();
    });

    it('clears cache and notifies listeners when unsubscribe reports loggedOut, isolating throwing listeners', async () => {
        vi.mocked(innertubeClient.fetchYouTubeInitialPage).mockResolvedValueOnce({
            ok: true,
            initialData: createInitialChannelsPayload(['UC_ONE']),
            ytcfg: MOCK_YTCFG
        });
        await fetchSubscriptions();

        const notifications: FetchSubscriptionsResult[] = [];
        const unsubThrowing = subscribeSubscriptions(() => {
            throw new Error('subscriber failure');
        });
        const unsubHealthy = subscribeSubscriptions((res) => notifications.push(res));

        vi.mocked(innertubeClient.postInnerTubeUnsubscribe).mockResolvedValueOnce({
            responseContext: { mainAppWebResponseContext: { loggedOut: true } }
        });

        const res = await unsubscribeFromChannel('UC_ONE');
        unsubThrowing();
        unsubHealthy();

        expect(res).toEqual({ ok: false, channelId: 'UC_ONE', reason: 'loggedOut' });
        expect(getCachedSubscriptions()).toBeNull();
        expect(notifications.at(-1)?.loggedOut).toBe(true);
    });
});
