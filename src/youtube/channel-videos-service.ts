import type { DeckColumnConfig, DeckVideoItem } from '../shared/types';
import {
    buildChannelVideosUrl,
    isUnrecognizedChannelVideosPayload,
    parseChannelVideosResponse
} from './channel-videos-parser';
import { fetchYouTubeInitialPage, postInnerTubeBrowse } from './innertube-client';
import {
    DEFAULT_YOUTUBE_ORIGIN,
    type YtCfgData,
    isLoggedOutResponse
} from './json-utils';

export type ChannelVideosFetchStatus =
    | 'ok'
    | 'empty'
    | 'loggedOut'
    | 'unrecognizedFormat'
    | 'error';

export interface ChannelVideosResult {
    status: ChannelVideosFetchStatus;
    videos: DeckVideoItem[];
    hasMore: boolean;
    errorMessage?: string;
}

export interface FetchChannelVideosOptions {
    forceRefresh?: boolean;
}

interface ChannelFeedCacheEntry {
    videos: DeckVideoItem[];
    continuationToken: string;
    ytcfg: YtCfgData;
    seenVideoIds: Set<string>;
}

const MAX_CONCURRENT_REQUESTS = 4;
const MAX_CACHED_CHANNELS = 50;

const feedCache = new Map<string, ChannelFeedCacheEntry>();
const channelGenerations = new Map<string, number>();
let globalGeneration = 0;
const inFlightInitial = new Map<
    string,
    { generation: number; globalGeneration: number; promise: Promise<ChannelVideosResult> }
>();
const inFlightMore = new Map<
    string,
    { entry: ChannelFeedCacheEntry; promise: Promise<ChannelVideosResult> }
>();
let activeRequests = 0;
const waitQueue: Array<() => void> = [];

function getChannelGeneration(channelId: string): number {
    return channelGenerations.get(channelId) ?? 0;
}

function bumpChannelGeneration(channelId: string): number {
    const next = getChannelGeneration(channelId) + 1;
    channelGenerations.set(channelId, next);
    return next;
}

function getCacheEntry(channelId: string): ChannelFeedCacheEntry | undefined {
    const entry = feedCache.get(channelId);
    if (!entry) return undefined;
    // Refresh LRU order.
    feedCache.delete(channelId);
    feedCache.set(channelId, entry);
    return entry;
}

function setCacheEntry(channelId: string, entry: ChannelFeedCacheEntry): void {
    feedCache.delete(channelId);
    feedCache.set(channelId, entry);
    while (feedCache.size > MAX_CACHED_CHANNELS) {
        const oldestKey = feedCache.keys().next().value;
        if (oldestKey === undefined) break;
        feedCache.delete(oldestKey);
    }
}

function getOrigin(): string {
    return typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : DEFAULT_YOUTUBE_ORIGIN;
}

async function withRequestSlot<T>(task: () => Promise<T>): Promise<T> {
    if (activeRequests >= MAX_CONCURRENT_REQUESTS) {
        await new Promise<void>((resolve) => {
            waitQueue.push(resolve);
        });
    }

    activeRequests += 1;
    try {
        return await task();
    } finally {
        activeRequests -= 1;
        const next = waitQueue.shift();
        if (next) {
            next();
        }
    }
}

export function clearChannelVideosCache(channelId?: string): void {
    if (channelId) {
        bumpChannelGeneration(channelId);
        feedCache.delete(channelId);
        inFlightInitial.delete(channelId);
        inFlightMore.delete(channelId);
        return;
    }
    globalGeneration += 1;
    feedCache.clear();
    channelGenerations.clear();
    inFlightInitial.clear();
    inFlightMore.clear();
}

export async function fetchChannelVideosInitial(
    channel: DeckColumnConfig,
    options: FetchChannelVideosOptions = {}
): Promise<ChannelVideosResult> {
    const { channelId } = channel;
    if (!options.forceRefresh) {
        const cached = getCacheEntry(channelId);
        if (cached) {
            return {
                status: cached.videos.length > 0 ? 'ok' : 'empty',
                videos: [...cached.videos],
                hasMore: Boolean(cached.continuationToken)
            };
        }
        const pending = inFlightInitial.get(channelId);
        if (
            pending &&
            pending.generation === getChannelGeneration(channelId) &&
            pending.globalGeneration === globalGeneration
        ) {
            return pending.promise;
        }
    } else {
        bumpChannelGeneration(channelId);
        feedCache.delete(channelId);
        inFlightMore.delete(channelId);
    }

    const origin = getOrigin();
    const targetUrl = buildChannelVideosUrl(channel, origin);
    if (!targetUrl) {
        return { status: 'error', videos: [], hasMore: false };
    }

    const startGeneration = getChannelGeneration(channelId);
    const startGlobalGeneration = globalGeneration;
    const isCurrent = (): boolean =>
        getChannelGeneration(channelId) === startGeneration &&
        globalGeneration === startGlobalGeneration;

    const promise = withRequestSlot<ChannelVideosResult>(async () => {
        const page = await fetchYouTubeInitialPage(targetUrl);
        if (!page.ok) {
            return {
                status: 'error',
                videos: [],
                hasMore: false,
                errorMessage: page.errorMessage
            };
        }

        const { initialData, ytcfg } = page;
        if (!initialData) {
            if (isLoggedOutResponse({}, ytcfg)) {
                return { status: 'loggedOut', videos: [], hasMore: false };
            }
            return { status: 'unrecognizedFormat', videos: [], hasMore: false };
        }

        const parsed = parseChannelVideosResponse(initialData, origin);
        if (parsed.videos.length === 0 && !parsed.continuationToken) {
            if (isLoggedOutResponse(initialData, ytcfg)) {
                return { status: 'loggedOut', videos: [], hasMore: false };
            }
            if (isUnrecognizedChannelVideosPayload(initialData, parsed)) {
                return { status: 'unrecognizedFormat', videos: [], hasMore: false };
            }
            if (isCurrent()) {
                setCacheEntry(channelId, {
                    videos: [],
                    continuationToken: '',
                    ytcfg,
                    seenVideoIds: new Set()
                });
            }
            return { status: 'empty', videos: [], hasMore: false };
        }

        if (isCurrent()) {
            setCacheEntry(channelId, {
                videos: [...parsed.videos],
                continuationToken: parsed.continuationToken,
                ytcfg,
                seenVideoIds: new Set(parsed.videos.map((video) => video.videoId))
            });
        }

        return {
            status: 'ok',
            videos: [...parsed.videos],
            hasMore: Boolean(parsed.continuationToken)
        };
    }).finally(() => {
        if (inFlightInitial.get(channelId)?.promise === promise) {
            inFlightInitial.delete(channelId);
        }
    });

    inFlightInitial.set(channelId, {
        generation: startGeneration,
        globalGeneration: startGlobalGeneration,
        promise
    });

    return promise;
}

export async function fetchChannelVideosMore(
    channelId: string
): Promise<ChannelVideosResult> {
    const entry = getCacheEntry(channelId);
    if (!entry) {
        return { status: 'error', videos: [], hasMore: false };
    }

    if (!entry.continuationToken) {
        return {
            status: entry.videos.length > 0 ? 'ok' : 'empty',
            videos: [...entry.videos],
            hasMore: false
        };
    }

    const pending = inFlightMore.get(channelId);
    if (pending && pending.entry === entry) {
        return pending.promise;
    }

    const tokenToFetch = entry.continuationToken;
    const ytcfg = entry.ytcfg;

    const promise = withRequestSlot<ChannelVideosResult>(async () => {
        const payload = await postInnerTubeBrowse({ continuation: tokenToFetch }, ytcfg);
        if (!payload) {
            return {
                status: 'error',
                videos: [...entry.videos],
                hasMore: Boolean(entry.continuationToken)
            };
        }

        if (isLoggedOutResponse(payload, ytcfg)) {
            clearChannelVideosCache(channelId);
            return { status: 'loggedOut', videos: [], hasMore: false };
        }

        const currentEntry = feedCache.get(channelId);
        if (!currentEntry || currentEntry !== entry) {
            return {
                status: 'ok',
                videos: currentEntry ? [...currentEntry.videos] : [],
                hasMore: Boolean(currentEntry?.continuationToken)
            };
        }

        const parsed = parseChannelVideosResponse(payload, getOrigin());
        for (const video of parsed.videos) {
            if (!currentEntry.seenVideoIds.has(video.videoId)) {
                currentEntry.seenVideoIds.add(video.videoId);
                currentEntry.videos.push(video);
            }
        }
        currentEntry.continuationToken = parsed.continuationToken;

        return {
            status: currentEntry.videos.length > 0 ? 'ok' : 'empty',
            videos: [...currentEntry.videos],
            hasMore: Boolean(currentEntry.continuationToken)
        };
    }).finally(() => {
        if (inFlightMore.get(channelId)?.promise === promise) {
            inFlightMore.delete(channelId);
        }
    });

    inFlightMore.set(channelId, { entry, promise });
    return promise;
}
