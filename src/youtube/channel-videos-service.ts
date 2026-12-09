import type { DeckColumnConfig, DeckVideoItem } from '../shared/types';
import {
    isUnrecognizedChannelVideosPayload,
    parseChannelVideosResponse
} from './channel-videos-parser';
import { postInnerTubeBrowse } from './innertube-client';
import {
    DEFAULT_YOUTUBE_ORIGIN,
    type YtCfgData,
    extractYtCfg,
    extractYtInitialData,
    isLoggedOutResponse,
    normalizeChannelUrl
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
const TRAILING_TAB_RE = /\/(?:featured|videos|shorts|streams|playlists|community|posts|about)$/i;

const feedCache = new Map<string, ChannelFeedCacheEntry>();
let activeRequests = 0;
const waitQueue: Array<() => void> = [];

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

export function buildChannelVideosUrl(
    channel: Pick<DeckColumnConfig, 'channelId' | 'handle' | 'url'>,
    origin: string = getOrigin()
): string {
    const rawCandidate =
        channel.url.trim() ||
        (channel.handle.trim()
            ? channel.handle.startsWith('@')
                ? `/${channel.handle.trim()}`
                : `/@${channel.handle.trim()}`
            : '') ||
        (channel.channelId.trim() ? `/channel/${channel.channelId.trim()}` : '');

    if (!rawCandidate) {
        return '';
    }

    const normalized = normalizeChannelUrl(rawCandidate, origin)
        .split(/[?#]/)[0]
        .replace(/\/+$/, '')
        .replace(TRAILING_TAB_RE, '');

    return normalized ? `${normalized}/videos` : '';
}

function getChannelKey(channel: Pick<DeckColumnConfig, 'id' | 'channelId'>): string {
    return channel.channelId || channel.id;
}

export function clearChannelVideosCache(channelKey?: string): void {
    if (channelKey) {
        feedCache.delete(channelKey);
        return;
    }
    feedCache.clear();
}

export async function fetchChannelVideosInitial(
    channel: DeckColumnConfig,
    options: FetchChannelVideosOptions = {}
): Promise<ChannelVideosResult> {
    const channelKey = getChannelKey(channel);
    if (!options.forceRefresh) {
        const cached = feedCache.get(channelKey);
        if (cached) {
            return {
                status: cached.videos.length > 0 ? 'ok' : 'empty',
                videos: [...cached.videos],
                hasMore: Boolean(cached.continuationToken)
            };
        }
    } else {
        feedCache.delete(channelKey);
    }

    const origin = getOrigin();
    const targetUrl = buildChannelVideosUrl(channel, origin);
    if (!targetUrl) {
        return { status: 'error', videos: [], hasMore: false };
    }

    return withRequestSlot(async () => {
        let response: Response;
        try {
            response = await fetch(targetUrl, { credentials: 'include' });
        } catch (err) {
            return {
                status: 'error',
                videos: [],
                hasMore: false,
                errorMessage: err instanceof Error ? err.message : undefined
            };
        }

        if (!response.ok) {
            return {
                status: 'error',
                videos: [],
                hasMore: false,
                errorMessage: `HTTP ${response.status}`
            };
        }

        const html = await response.text();
        const initialData = extractYtInitialData(html);
        const ytcfg = extractYtCfg(html);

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
            feedCache.set(channelKey, {
                videos: [],
                continuationToken: '',
                ytcfg,
                seenVideoIds: new Set()
            });
            return { status: 'empty', videos: [], hasMore: false };
        }

        const seenVideoIds = new Set(parsed.videos.map((video) => video.videoId));
        feedCache.set(channelKey, {
            videos: [...parsed.videos],
            continuationToken: parsed.continuationToken,
            ytcfg,
            seenVideoIds
        });

        return {
            status: 'ok',
            videos: [...parsed.videos],
            hasMore: Boolean(parsed.continuationToken)
        };
    });
}

export async function fetchChannelVideosMore(
    channelKey: string
): Promise<ChannelVideosResult> {
    const entry = feedCache.get(channelKey);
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

    const tokenToFetch = entry.continuationToken;
    const ytcfg = entry.ytcfg;

    return withRequestSlot(async () => {
        const payload = await postInnerTubeBrowse({ continuation: tokenToFetch }, ytcfg);
        if (!payload) {
            return {
                status: 'error',
                videos: [...entry.videos],
                hasMore: Boolean(entry.continuationToken)
            };
        }

        const currentEntry = feedCache.get(channelKey);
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
    });
}
