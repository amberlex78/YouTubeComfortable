import type { DeckColumnConfig, DeckVideoItem } from '../shared/types';
import {
    DEFAULT_YOUTUBE_ORIGIN,
    extractContinuationToken,
    getNestedRecord,
    getNestedString,
    isRecord,
    normalizeChannelUrl,
    normalizeThumbnailUrl,
    readText
} from './json-utils';

export interface ParsedChannelVideosPage {
    videos: DeckVideoItem[];
    continuationToken: string;
}

const TRAILING_CHANNEL_TAB_RE =
    /\/(?:featured|videos|shorts|streams|releases|courses|podcasts|playlists|community|posts|store|about|search)$/i;

export function buildChannelVideosUrl(
    channel: Pick<DeckColumnConfig, 'channelId' | 'handle' | 'url'>,
    origin: string = DEFAULT_YOUTUBE_ORIGIN
): string {
    const rawHandle = channel.handle.trim();
    const rawCandidate =
        channel.url.trim() ||
        (rawHandle ? (rawHandle.startsWith('@') ? `/${rawHandle}` : `/@${rawHandle}`) : '') ||
        (channel.channelId.trim() ? `/channel/${channel.channelId.trim()}` : '');

    if (!rawCandidate) {
        return '';
    }

    const normalized = normalizeChannelUrl(rawCandidate, origin)
        .split(/[?#]/)[0]
        .replace(/\/+$/, '')
        .replace(TRAILING_CHANNEL_TAB_RE, '');

    return normalized ? `${normalized}/videos` : '';
}

const SKIP_CONTAINER_KEYS = new Set([
    'reelShelfRenderer',
    'shortsLockupViewModel',
    'reelItemRenderer',
    'channelVideoPlayerRenderer',
    'videoPreviewRenderer',
    'header',
    'topbar',
    'guide',
    'responseContext'
]);

const SKIP_LOCKUP_CONTENT_TYPES = new Set([
    'LOCKUP_CONTENT_TYPE_PLAYLIST',
    'LOCKUP_CONTENT_TYPE_CHANNEL',
    'LOCKUP_CONTENT_TYPE_PODCAST',
    'LOCKUP_CONTENT_TYPE_SHORTS'
]);

const CONTINUATION_ACTION_KEYS = [
    'appendContinuationItemsAction',
    'reloadContinuationItemsCommand'
] as const;

function isShortsPath(urlPath: string): boolean {
    return /(?:^|\/)shorts(?:\/|\?|$)/i.test(urlPath);
}

function pickVideoThumbnailUrl(
    thumbnails: unknown,
    videoId: string,
    origin: string
): string {
    if (Array.isArray(thumbnails) && thumbnails.length > 0) {
        const preferred = thumbnails.filter(
            (item) => isRecord(item) && typeof item.width === 'number' && item.width >= 240
        );
        const resolved = normalizeThumbnailUrl(
            preferred.length > 0 ? preferred : thumbnails,
            origin
        );
        if (resolved) {
            return resolved;
        }
    }

    return videoId ? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` : '';
}

function buildWatchUrl(videoId: string, origin: string): string {
    const cleanOrigin = origin.replace(/\/+$/, '');
    return `${cleanOrigin}/watch?v=${encodeURIComponent(videoId)}`;
}

function extractOverlayDuration(overlays: unknown): { duration: string; isShortsOverlay: boolean } {
    if (!Array.isArray(overlays)) {
        return { duration: '', isShortsOverlay: false };
    }

    for (const overlay of overlays) {
        if (!isRecord(overlay)) {
            continue;
        }

        const timeRenderer = overlay.thumbnailOverlayTimeStatusRenderer;
        if (isRecord(timeRenderer)) {
            if (timeRenderer.style === 'SHORTS') {
                return { duration: '', isShortsOverlay: true };
            }
            const text = readText(timeRenderer.text);
            if (text) {
                return { duration: text, isShortsOverlay: false };
            }
        }

        const badgeOverlay =
            overlay.thumbnailOverlayBadgeViewModel ?? overlay.thumbnailBottomOverlayViewModel;
        if (isRecord(badgeOverlay)) {
            const badges = Array.isArray(badgeOverlay.thumbnailBadges)
                ? badgeOverlay.thumbnailBadges
                : Array.isArray(badgeOverlay.badges)
                  ? badgeOverlay.badges
                  : [];
            for (const badge of badges) {
                if (!isRecord(badge)) {
                    continue;
                }
                const vm = badge.thumbnailBadgeViewModel;
                if (!isRecord(vm)) {
                    continue;
                }
                if (vm.badgeStyle === 'THUMBNAIL_OVERLAY_BADGE_STYLE_SHORTS') {
                    return { duration: '', isShortsOverlay: true };
                }
                const text = readText(vm.text);
                if (text) {
                    return { duration: text, isShortsOverlay: false };
                }
            }
        }
    }

    return { duration: '', isShortsOverlay: false };
}

function parseClassicVideoRenderer(
    node: Record<string, unknown>,
    origin: string
): DeckVideoItem | null {
    const videoId = typeof node.videoId === 'string' ? node.videoId.trim() : '';
    if (!videoId) {
        return null;
    }

    const navUrl = getNestedString(
        node,
        'navigationEndpoint',
        'commandMetadata',
        'webCommandMetadata',
        'url'
    );
    if (navUrl && isShortsPath(navUrl)) {
        return null;
    }

    const title = readText(node.title);
    if (!title) {
        return null;
    }

    const overlayInfo = extractOverlayDuration(node.thumbnailOverlays);
    if (overlayInfo.isShortsOverlay) {
        return null;
    }

    const durationText = readText(node.lengthText) || overlayInfo.duration;
    const viewCountText =
        readText(node.shortViewCountText) || readText(node.viewCountText);
    const publishedTimeText = readText(node.publishedTimeText);
    const thumbnail = pickVideoThumbnailUrl(
        getNestedRecord(node, 'thumbnail')?.thumbnails,
        videoId,
        origin
    );

    return {
        videoId,
        title,
        url: buildWatchUrl(videoId, origin),
        thumbnail,
        durationText,
        viewCountText,
        publishedTimeText
    };
}

function extractWizMetadataParts(lockup: Record<string, unknown>): {
    viewCountText: string;
    publishedTimeText: string;
} {
    const metadataRows = getNestedRecord(
        lockup,
        'metadata',
        'lockupMetadataViewModel',
        'metadata',
        'contentMetadataViewModel'
    )?.metadataRows;

    if (!Array.isArray(metadataRows) || metadataRows.length === 0) {
        return { viewCountText: '', publishedTimeText: '' };
    }

    const collectedRows: string[][] = [];
    for (const row of metadataRows) {
        if (!isRecord(row) || !Array.isArray(row.metadataParts)) {
            continue;
        }
        const parts = row.metadataParts
            .map((part) => (isRecord(part) ? readText(part.text) : ''))
            .filter(Boolean);
        if (parts.length > 0) {
            collectedRows.push(parts);
        }
    }

    for (let i = collectedRows.length - 1; i >= 0; i -= 1) {
        const parts = collectedRows[i];
        if (parts.length >= 2) {
            return {
                viewCountText: parts[0],
                publishedTimeText: parts[1]
            };
        }
    }

    const lastRow = collectedRows[collectedRows.length - 1];
    if (lastRow && lastRow.length === 1) {
        return {
            viewCountText: '',
            publishedTimeText: lastRow[0]
        };
    }

    return { viewCountText: '', publishedTimeText: '' };
}

function parseLockupViewModel(
    node: Record<string, unknown>,
    origin: string
): DeckVideoItem | null {
    const contentType = typeof node.contentType === 'string' ? node.contentType : '';
    if (contentType && SKIP_LOCKUP_CONTENT_TYPES.has(contentType)) {
        return null;
    }

    const onTapCommand = getNestedRecord(
        node,
        'rendererContext',
        'commandContext',
        'onTap',
        'innertubeCommand'
    );
    const navUrl = onTapCommand
        ? getNestedString(onTapCommand, 'commandMetadata', 'webCommandMetadata', 'url')
        : '';
    if (navUrl && isShortsPath(navUrl)) {
        return null;
    }

    const watchVideoId = onTapCommand
        ? getNestedString(onTapCommand, 'watchEndpoint', 'videoId')
        : '';
    const contentId = typeof node.contentId === 'string' ? node.contentId.trim() : '';
    const videoId = watchVideoId || (contentType === 'LOCKUP_CONTENT_TYPE_VIDEO' ? contentId : '');
    if (!videoId) {
        return null;
    }

    const title = readText(
        getNestedRecord(node, 'metadata', 'lockupMetadataViewModel', 'title')
    );
    if (!title) {
        return null;
    }

    const thumbnailVm = getNestedRecord(node, 'contentImage', 'thumbnailViewModel');
    const overlayInfo = extractOverlayDuration(thumbnailVm?.overlays);
    if (overlayInfo.isShortsOverlay) {
        return null;
    }

    const imageSources = thumbnailVm
        ? getNestedRecord(thumbnailVm, 'image')?.sources
        : undefined;
    const thumbnail = pickVideoThumbnailUrl(imageSources, videoId, origin);
    const { viewCountText, publishedTimeText } = extractWizMetadataParts(node);

    return {
        videoId,
        title,
        url: buildWatchUrl(videoId, origin),
        thumbnail,
        durationText: overlayInfo.duration,
        viewCountText,
        publishedTimeText
    };
}

function selectParseRoots(payload: Record<string, unknown>): unknown[] {
    const roots: unknown[] = [];

    const tabs = getNestedRecord(payload, 'contents', 'twoColumnBrowseResultsRenderer')?.tabs;
    if (Array.isArray(tabs) && tabs.length > 0) {
        const selectedTab = tabs.find(
            (tab) => isRecord(tab) && isRecord(tab.tabRenderer) && tab.tabRenderer.selected === true
        );
        if (isRecord(selectedTab) && isRecord(selectedTab.tabRenderer)) {
            if (selectedTab.tabRenderer.content !== undefined) {
                roots.push(selectedTab.tabRenderer.content);
            }
        }
    }

    const actions = payload.onResponseReceivedActions;
    if (Array.isArray(actions)) {
        for (const action of actions) {
            if (!isRecord(action)) {
                continue;
            }
            for (const key of CONTINUATION_ACTION_KEYS) {
                const actionBody = action[key];
                if (isRecord(actionBody) && Array.isArray(actionBody.continuationItems)) {
                    roots.push(actionBody.continuationItems);
                }
            }
        }
    }

    if (roots.length > 0) {
        return roots;
    }

    return [payload];
}

function collectFromTree(
    node: unknown,
    origin: string,
    seenVideoIds: Set<string>,
    videos: DeckVideoItem[],
    state: { continuationToken: string }
): void {
    if (Array.isArray(node)) {
        for (const item of node) {
            collectFromTree(item, origin, seenVideoIds, videos, state);
        }
        return;
    }

    if (!isRecord(node)) {
        return;
    }

    const videoRenderer = node.videoRenderer ?? node.gridVideoRenderer;
    if (isRecord(videoRenderer)) {
        const item = parseClassicVideoRenderer(videoRenderer, origin);
        if (item && !seenVideoIds.has(item.videoId)) {
            seenVideoIds.add(item.videoId);
            videos.push(item);
        }
        return;
    }

    if (isRecord(node.lockupViewModel)) {
        const item = parseLockupViewModel(node.lockupViewModel, origin);
        if (item && !seenVideoIds.has(item.videoId)) {
            seenVideoIds.add(item.videoId);
            videos.push(item);
        }
        return;
    }

    if (!state.continuationToken && isRecord(node.continuationItemRenderer)) {
        const token = extractContinuationToken(node.continuationItemRenderer);
        if (token) {
            state.continuationToken = token;
        }
        return;
    }

    for (const [key, value] of Object.entries(node)) {
        if (SKIP_CONTAINER_KEYS.has(key)) {
            continue;
        }
        collectFromTree(value, origin, seenVideoIds, videos, state);
    }
}

export function parseChannelVideosResponse(
    payload: unknown,
    origin: string = DEFAULT_YOUTUBE_ORIGIN
): ParsedChannelVideosPage {
    if (!isRecord(payload)) {
        return { videos: [], continuationToken: '' };
    }

    const videos: DeckVideoItem[] = [];
    const seenVideoIds = new Set<string>();
    const state = { continuationToken: '' };

    const roots = selectParseRoots(payload);
    for (const root of roots) {
        collectFromTree(root, origin, seenVideoIds, videos, state);
    }

    return {
        videos,
        continuationToken: state.continuationToken
    };
}

function containsKnownContainerMarker(node: unknown): boolean {
    if (Array.isArray(node)) {
        return node.some((item) => containsKnownContainerMarker(item));
    }
    if (!isRecord(node)) {
        return false;
    }

    if (
        'richGridRenderer' in node ||
        'gridRenderer' in node ||
        'messageRenderer' in node ||
        'feedNudgeRenderer' in node ||
        'sectionListRenderer' in node
    ) {
        return true;
    }

    return Object.values(node).some((value) => containsKnownContainerMarker(value));
}

export function isUnrecognizedChannelVideosPayload(
    payload: unknown,
    parsed: ParsedChannelVideosPage
): boolean {
    if (parsed.videos.length > 0 || Boolean(parsed.continuationToken)) {
        return false;
    }

    if (!isRecord(payload)) {
        return true;
    }

    const tabs = getNestedRecord(payload, 'contents', 'twoColumnBrowseResultsRenderer')?.tabs;
    if (Array.isArray(tabs) && tabs.length > 0) {
        return false;
    }

    if (Array.isArray(payload.onResponseReceivedActions)) {
        return false;
    }

    return !containsKnownContainerMarker(payload);
}
