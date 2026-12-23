import type { DeckColumnConfig, DeckVideoItem } from '../shared/types';
import {
    clearChannelVideosCache,
    fetchChannelVideosInitial,
    fetchChannelVideosMore
} from '../youtube/channel-videos-service';
import type { ColumnViewState } from './ui/channel-column';

export const INITIAL_VISIBLE_VIDEOS = 5;
export const LOAD_MORE_STEP = 5;

interface ColumnRuntimeFeed {
    videos: DeckVideoItem[];
    visibleCount: number;
    hasMoreRemote: boolean;
    requestToken: number;
    isLoadingMore: boolean;
}

export interface DeckFeedsControllerMessages {
    loggedOut: string;
    columnUnrecognizedFormat: string;
    columnLoadError: string;
}

export interface DeckFeedsControllerOptions {
    messages: DeckFeedsControllerMessages;
    setColumnState: (channelId: string, state: ColumnViewState) => void;
    onErrorToast: (message: string) => void;
    fetchInitial?: typeof fetchChannelVideosInitial;
    fetchMore?: typeof fetchChannelVideosMore;
    clearCache?: typeof clearChannelVideosCache;
}

export interface DeckFeedsController {
    loadColumn: (column: DeckColumnConfig, forceRefresh?: boolean) => void;
    loadMore: (channelId: string) => void;
    refreshAll: (columns: readonly DeckColumnConfig[]) => void;
    unmountColumn: (channelId: string) => void;
}

export function createDeckFeedsController({
    messages,
    setColumnState,
    onErrorToast,
    fetchInitial = fetchChannelVideosInitial,
    fetchMore = fetchChannelVideosMore,
    clearCache = clearChannelVideosCache
}: DeckFeedsControllerOptions): DeckFeedsController {
    const runtimeFeeds = new Map<string, ColumnRuntimeFeed>();

    function renderReadyFeed(channelId: string, feed: ColumnRuntimeFeed): void {
        if (feed.videos.length === 0) {
            setColumnState(channelId, { status: 'empty' });
            return;
        }
        setColumnState(channelId, {
            status: 'ready',
            videos: feed.videos.slice(0, feed.visibleCount),
            hasMore: feed.visibleCount < feed.videos.length || feed.hasMoreRemote,
            isLoadingMore: feed.isLoadingMore
        });
    }

    function loadColumn(column: DeckColumnConfig, forceRefresh = false): void {
        const { channelId } = column;
        const prev = runtimeFeeds.get(channelId);
        const requestToken = (prev?.requestToken ?? 0) + 1;

        const feed: ColumnRuntimeFeed = {
            videos: [],
            visibleCount: INITIAL_VISIBLE_VIDEOS,
            hasMoreRemote: false,
            requestToken,
            isLoadingMore: false
        };
        runtimeFeeds.set(channelId, feed);
        setColumnState(channelId, { status: 'loading' });

        void fetchInitial(column, { forceRefresh })
            .then((result) => {
                const current = runtimeFeeds.get(channelId);
                if (!current || current.requestToken !== requestToken) {
                    return;
                }

                if (result.status === 'empty') {
                    setColumnState(channelId, { status: 'empty' });
                    return;
                }
                if (result.status === 'loggedOut') {
                    setColumnState(channelId, { status: 'error', message: messages.loggedOut });
                    return;
                }
                if (result.status === 'unrecognizedFormat') {
                    setColumnState(channelId, {
                        status: 'error',
                        message: messages.columnUnrecognizedFormat
                    });
                    return;
                }
                if (result.status === 'error') {
                    setColumnState(channelId, {
                        status: 'error',
                        message: messages.columnLoadError
                    });
                    return;
                }

                current.videos = result.videos;
                current.hasMoreRemote = result.hasMore;
                renderReadyFeed(channelId, current);
            })
            .catch(() => {
                const current = runtimeFeeds.get(channelId);
                if (!current || current.requestToken !== requestToken) {
                    return;
                }
                setColumnState(channelId, { status: 'error', message: messages.columnLoadError });
            });
    }

    function loadMore(channelId: string): void {
        const feed = runtimeFeeds.get(channelId);
        if (!feed || feed.isLoadingMore) {
            return;
        }

        if (feed.visibleCount < feed.videos.length) {
            feed.visibleCount = Math.min(feed.videos.length, feed.visibleCount + LOAD_MORE_STEP);
            renderReadyFeed(channelId, feed);
            return;
        }

        if (!feed.hasMoreRemote) {
            return;
        }

        const requestToken = feed.requestToken;
        feed.isLoadingMore = true;
        renderReadyFeed(channelId, feed);

        void fetchMore(channelId)
            .then((result) => {
                const current = runtimeFeeds.get(channelId);
                if (!current || current.requestToken !== requestToken) {
                    return;
                }

                current.isLoadingMore = false;
                if (result.status === 'error') {
                    onErrorToast(messages.columnLoadError);
                    renderReadyFeed(channelId, current);
                    return;
                }

                current.videos = result.videos;
                current.hasMoreRemote = result.hasMore;
                current.visibleCount = Math.min(
                    current.videos.length,
                    current.visibleCount + LOAD_MORE_STEP
                );
                renderReadyFeed(channelId, current);
            })
            .catch(() => {
                const current = runtimeFeeds.get(channelId);
                if (!current || current.requestToken !== requestToken) {
                    return;
                }
                current.isLoadingMore = false;
                onErrorToast(messages.columnLoadError);
                renderReadyFeed(channelId, current);
            });
    }

    function refreshAll(columns: readonly DeckColumnConfig[]): void {
        clearCache();
        for (const col of columns) {
            loadColumn(col, true);
        }
    }

    function unmountColumn(channelId: string): void {
        runtimeFeeds.delete(channelId);
    }

    return {
        loadColumn,
        loadMore,
        refreshAll,
        unmountColumn
    };
}
