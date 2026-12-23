import { describe, expect, it, vi } from 'vitest';
import {
    createDeckFeedsController,
    INITIAL_VISIBLE_VIDEOS,
    LOAD_MORE_STEP,
    type DeckFeedsControllerMessages
} from '../src/deck/deck-feeds-controller';
import type { ColumnViewState } from '../src/deck/ui/channel-column';
import type { DeckColumnConfig, DeckVideoItem } from '../src/shared/types';
import type { ChannelVideosResult } from '../src/youtube/channel-videos-service';

const MESSAGES: DeckFeedsControllerMessages = {
    loggedOut: 'Signed out',
    columnUnrecognizedFormat: 'Unrecognized format',
    columnLoadError: 'Load error'
};

function makeColumn(channelId: string): DeckColumnConfig {
    return {
        channelId,
        title: `Channel ${channelId}`,
        handle: `@${channelId}`,
        avatar: `https://yt3.ggpht.com/${channelId}.jpg`,
        url: `https://www.youtube.com/channel/${channelId}`
    };
}

function makeVideos(count: number, prefix = 'v'): DeckVideoItem[] {
    return Array.from({ length: count }, (_, idx) => ({
        videoId: `${prefix}${idx + 1}`,
        title: `Video ${idx + 1}`,
        url: `https://www.youtube.com/watch?v=${prefix}${idx + 1}`,
        thumbnail: `https://i.ytimg.com/vi/${prefix}${idx + 1}/hqdefault.jpg`,
        durationText: '10:00',
        viewCountText: '1K views',
        publishedTimeText: '1 day ago'
    }));
}

function createDeferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

async function flushPromises(): Promise<void> {
    await Promise.resolve();
    await Promise.resolve();
}

describe('createDeckFeedsController', () => {
    it('loads initial videos, paginates locally first, then fetches remote pages', async () => {
        const states: Array<{ channelId: string; state: ColumnViewState }> = [];
        const toasts: string[] = [];
        const initialVideos = makeVideos(7, 'init');
        const extendedVideos = [...initialVideos, ...makeVideos(4, 'more')];

        const fetchInitial = vi.fn(async (): Promise<ChannelVideosResult> => ({
            status: 'ok',
            videos: initialVideos,
            hasMore: true
        }));
        const fetchMore = vi.fn(async (): Promise<ChannelVideosResult> => ({
            status: 'ok',
            videos: extendedVideos,
            hasMore: false
        }));

        const controller = createDeckFeedsController({
            messages: MESSAGES,
            setColumnState: (channelId, state) => states.push({ channelId, state }),
            onErrorToast: (message) => toasts.push(message),
            fetchInitial,
            fetchMore,
            clearCache: vi.fn()
        });

        const col = makeColumn('UC_ALPHA');
        controller.loadColumn(col);

        expect(states[0]).toEqual({ channelId: 'UC_ALPHA', state: { status: 'loading' } });
        expect(fetchInitial).toHaveBeenCalledWith(col, { forceRefresh: false });

        await flushPromises();

        expect(states[1]).toEqual({
            channelId: 'UC_ALPHA',
            state: {
                status: 'ready',
                videos: initialVideos.slice(0, INITIAL_VISIBLE_VIDEOS),
                hasMore: true,
                isLoadingMore: false
            }
        });

        // First loadMore reveals remaining local videos (5 -> 7) without remote call
        controller.loadMore('UC_ALPHA');
        expect(fetchMore).not.toHaveBeenCalled();
        expect(states[2]).toEqual({
            channelId: 'UC_ALPHA',
            state: {
                status: 'ready',
                videos: initialVideos,
                hasMore: true,
                isLoadingMore: false
            }
        });

        // Second loadMore fetches remote continuation and ignores duplicate concurrent calls
        const deferredMore = createDeferred<ChannelVideosResult>();
        fetchMore.mockReturnValueOnce(deferredMore.promise);

        controller.loadMore('UC_ALPHA');
        controller.loadMore('UC_ALPHA');
        expect(fetchMore).toHaveBeenCalledTimes(1);
        expect(states[3]).toEqual({
            channelId: 'UC_ALPHA',
            state: {
                status: 'ready',
                videos: initialVideos,
                hasMore: true,
                isLoadingMore: true
            }
        });

        deferredMore.resolve({
            status: 'ok',
            videos: extendedVideos,
            hasMore: false
        });
        await flushPromises();

        expect(states[4]).toEqual({
            channelId: 'UC_ALPHA',
            state: {
                status: 'ready',
                videos: extendedVideos.slice(0, Math.min(extendedVideos.length, 7 + LOAD_MORE_STEP)),
                hasMore: false,
                isLoadingMore: false
            }
        });
        expect(toasts).toEqual([]);
    });

    it('maps empty, loggedOut, unrecognizedFormat, error, and rejected initial loads to view states', async () => {
        const states = new Map<string, ColumnViewState>();
        const responses: Array<Promise<ChannelVideosResult>> = [
            Promise.resolve({ status: 'empty', videos: [], hasMore: false }),
            Promise.resolve({ status: 'ok', videos: [], hasMore: false }),
            Promise.resolve({ status: 'loggedOut', videos: [], hasMore: false }),
            Promise.resolve({ status: 'unrecognizedFormat', videos: [], hasMore: false }),
            Promise.resolve({ status: 'error', videos: [], hasMore: false }),
            Promise.reject(new Error('network failure'))
        ];
        const fetchInitial = vi.fn(() => responses.shift()!);

        const controller = createDeckFeedsController({
            messages: MESSAGES,
            setColumnState: (channelId, state) => states.set(channelId, state),
            onErrorToast: vi.fn(),
            fetchInitial,
            fetchMore: vi.fn(),
            clearCache: vi.fn()
        });

        const cases: Array<[string, ColumnViewState]> = [
            ['UC_EMPTY', { status: 'empty' }],
            ['UC_READY_EMPTY', { status: 'empty' }],
            ['UC_LOGGED_OUT', { status: 'error', message: MESSAGES.loggedOut }],
            ['UC_BAD_FORMAT', { status: 'error', message: MESSAGES.columnUnrecognizedFormat }],
            ['UC_ERR', { status: 'error', message: MESSAGES.columnLoadError }],
            ['UC_REJECT', { status: 'error', message: MESSAGES.columnLoadError }]
        ];

        for (const [id] of cases) {
            controller.loadColumn(makeColumn(id));
        }
        await flushPromises();

        for (const [id, expected] of cases) {
            expect(states.get(id)).toEqual(expected);
        }
    });

    it('ignores stale initial and pagination results after reload or unmount', async () => {
        const states: Array<{ channelId: string; state: ColumnViewState }> = [];
        const firstLoad = createDeferred<ChannelVideosResult>();
        const secondLoad = createDeferred<ChannelVideosResult>();
        const fetchInitial = vi
            .fn<() => Promise<ChannelVideosResult>>()
            .mockReturnValueOnce(firstLoad.promise)
            .mockReturnValueOnce(secondLoad.promise);

        const controller = createDeckFeedsController({
            messages: MESSAGES,
            setColumnState: (channelId, state) => states.push({ channelId, state }),
            onErrorToast: vi.fn(),
            fetchInitial,
            fetchMore: vi.fn(),
            clearCache: vi.fn()
        });

        const col = makeColumn('UC_RACE');
        controller.loadColumn(col);
        controller.loadColumn(col, true);

        const freshVideos = makeVideos(2, 'fresh');
        secondLoad.resolve({ status: 'ok', videos: freshVideos, hasMore: false });
        await flushPromises();

        // Stale first request resolves later and must not overwrite fresh videos
        firstLoad.resolve({ status: 'ok', videos: makeVideos(2, 'stale'), hasMore: false });
        await flushPromises();

        expect(states[states.length - 1]).toEqual({
            channelId: 'UC_RACE',
            state: {
                status: 'ready',
                videos: freshVideos,
                hasMore: false,
                isLoadingMore: false
            }
        });

        // Unmounting during an active load ignores the eventual response
        const thirdLoad = createDeferred<ChannelVideosResult>();
        fetchInitial.mockReturnValueOnce(thirdLoad.promise);
        controller.loadColumn(col, true);
        const countBeforeUnmount = states.length;
        controller.unmountColumn('UC_RACE');

        thirdLoad.resolve({ status: 'ok', videos: makeVideos(1, 'ghost'), hasMore: false });
        await flushPromises();

        expect(states).toHaveLength(countBeforeUnmount);
    });

    it('shows error toast and resets loading state when loadMore fails or rejects', async () => {
        const states: ColumnViewState[] = [];
        const toasts: string[] = [];
        const videos = makeVideos(3, 'base');

        const fetchInitial = vi.fn(async (): Promise<ChannelVideosResult> => ({
            status: 'ok',
            videos,
            hasMore: true
        }));
        const fetchMore = vi
            .fn<() => Promise<ChannelVideosResult>>()
            .mockResolvedValueOnce({ status: 'error', videos, hasMore: true })
            .mockRejectedValueOnce(new Error('timeout'));

        const controller = createDeckFeedsController({
            messages: MESSAGES,
            setColumnState: (_channelId, state) => states.push(state),
            onErrorToast: (message) => toasts.push(message),
            fetchInitial,
            fetchMore,
            clearCache: vi.fn()
        });

        controller.loadColumn(makeColumn('UC_ERR_MORE'));
        await flushPromises();

        controller.loadMore('UC_ERR_MORE');
        await flushPromises();
        expect(toasts).toEqual([MESSAGES.columnLoadError]);
        expect(states[states.length - 1]).toEqual({
            status: 'ready',
            videos,
            hasMore: true,
            isLoadingMore: false
        });

        controller.loadMore('UC_ERR_MORE');
        await flushPromises();
        expect(toasts).toEqual([MESSAGES.columnLoadError, MESSAGES.columnLoadError]);
        expect(states[states.length - 1]).toEqual({
            status: 'ready',
            videos,
            hasMore: true,
            isLoadingMore: false
        });
    });

    it('clears cache and force-refreshes every column on refreshAll', () => {
        const clearCache = vi.fn();
        const fetchInitial = vi.fn(async (): Promise<ChannelVideosResult> => ({
            status: 'empty',
            videos: [],
            hasMore: false
        }));
        const setColumnState = vi.fn();

        const controller = createDeckFeedsController({
            messages: MESSAGES,
            setColumnState,
            onErrorToast: vi.fn(),
            fetchInitial,
            fetchMore: vi.fn(),
            clearCache
        });

        const columns = [makeColumn('UC_ONE'), makeColumn('UC_TWO')];
        controller.refreshAll(columns);

        expect(clearCache).toHaveBeenCalledTimes(1);
        expect(fetchInitial).toHaveBeenNthCalledWith(1, columns[0], { forceRefresh: true });
        expect(fetchInitial).toHaveBeenNthCalledWith(2, columns[1], { forceRefresh: true });
    });
});
