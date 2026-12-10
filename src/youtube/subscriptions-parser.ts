import type { SubscriptionChannel } from '../shared/types';
import {
    DEFAULT_YOUTUBE_ORIGIN,
    extractContinuationToken,
    getNestedRecord,
    getNestedString,
    isRecord,
    normalizeChannelUrl,
    normalizeThumbnailUrl,
    readText,
    safeDecodeHandle
} from './json-utils';

export function parseChannelRenderer(
    renderer: unknown,
    origin: string = DEFAULT_YOUTUBE_ORIGIN
): SubscriptionChannel | null {
    if (!isRecord(renderer)) {
        return null;
    }

    const channelId =
        getNestedString(renderer, 'channelId') ||
        getNestedString(renderer, 'navigationEndpoint', 'browseEndpoint', 'browseId');

    const title = readText(renderer.title).trim();
    if (!title && !channelId) {
        return null;
    }

    const rawPath =
        getNestedString(renderer, 'navigationEndpoint', 'browseEndpoint', 'canonicalBaseUrl') ||
        getNestedString(
            renderer,
            'navigationEndpoint',
            'commandMetadata',
            'webCommandMetadata',
            'url'
        ) ||
        (channelId ? `/channel/${channelId}` : '');

    const textA = readText(renderer.subscriberCountText).trim();
    const textB = readText(renderer.videoCountText).trim();

    let handle = '';
    let subscribers = '';

    if (textA.startsWith('@')) {
        handle = textA;
        subscribers = textB;
    } else if (textB.startsWith('@')) {
        handle = textB;
        subscribers = textA;
    } else {
        handle = safeDecodeHandle(rawPath);
        subscribers = textA;
    }

    const thumbSource = isRecord(renderer.thumbnail)
        ? renderer.thumbnail.thumbnails
        : isRecord(renderer.avatar)
          ? renderer.avatar.thumbnails
          : undefined;

    const avatar = normalizeThumbnailUrl(thumbSource, origin);
    const url = rawPath ? normalizeChannelUrl(rawPath, origin) : '';

    return {
        id: channelId || rawPath || title,
        channelId,
        title: title || handle || channelId,
        handle,
        subscribers,
        avatar,
        url
    };
}

function findViewModelCommand(
    viewModel: Record<string, unknown>,
    isChannelLockup: boolean
): Record<string, unknown> | null {
    const directCandidates: Array<Record<string, unknown> | null> = [
        getNestedRecord(viewModel, 'rendererContext', 'commandContext', 'onTap', 'innertubeCommand'),
        getNestedRecord(viewModel, 'onTap', 'innertubeCommand'),
        getNestedRecord(viewModel, 'navigationEndpoint'),
        isRecord(viewModel.browseEndpoint) ? { browseEndpoint: viewModel.browseEndpoint } : null
    ];

    for (const candidate of directCandidates) {
        if (!candidate) {
            continue;
        }
        if (isRecord(candidate.watchEndpoint) || isRecord(candidate.reelWatchEndpoint)) {
            return null;
        }
        if (isRecord(candidate.browseEndpoint)) {
            return candidate;
        }
    }

    if (!isChannelLockup) {
        return null;
    }

    const lockupMeta = getNestedRecord(viewModel, 'metadata', 'lockupMetadataViewModel');
    const titleObj = isRecord(lockupMeta?.title) ? lockupMeta.title : null;
    if (titleObj && Array.isArray(titleObj.commandRuns)) {
        for (const run of titleObj.commandRuns) {
            if (isRecord(run)) {
                const cmd = getNestedRecord(run, 'onTap', 'innertubeCommand');
                if (cmd && isRecord(cmd.browseEndpoint)) {
                    return cmd;
                }
            }
        }
    }

    const fallbackAvatarCmd =
        getNestedRecord(
            viewModel,
            'metadata',
            'lockupMetadataViewModel',
            'image',
            'decoratedAvatarViewModel',
            'rendererContext',
            'commandContext',
            'onTap',
            'innertubeCommand'
        ) ??
        getNestedRecord(
            viewModel,
            'contentImage',
            'decoratedAvatarViewModel',
            'rendererContext',
            'commandContext',
            'onTap',
            'innertubeCommand'
        );

    return fallbackAvatarCmd && isRecord(fallbackAvatarCmd.browseEndpoint)
        ? fallbackAvatarCmd
        : null;
}

function extractSourcesFromAvatarHolder(holder: Record<string, unknown> | null): unknown {
    if (!holder) {
        return undefined;
    }

    const avatarCandidates: Array<Record<string, unknown> | null> = [
        isRecord(holder.avatarViewModel) ? holder.avatarViewModel : null,
        getNestedRecord(holder, 'decoratedAvatarViewModel', 'avatar', 'avatarViewModel'),
        getNestedRecord(holder, 'decoratedAvatarViewModel', 'avatarViewModel'),
        getNestedRecord(holder, 'avatar', 'avatarViewModel')
    ];

    for (const avatarVm of avatarCandidates) {
        if (!avatarVm) {
            continue;
        }
        const sources =
            getNestedRecord(avatarVm, 'image')?.sources ??
            avatarVm.sources ??
            getNestedRecord(avatarVm, 'thumbnail')?.thumbnails;
        if (Array.isArray(sources) && sources.length > 0) {
            return sources;
        }
    }

    const directSources =
        getNestedRecord(holder, 'image')?.sources ??
        getNestedRecord(holder, 'thumbnail')?.thumbnails;
    if (Array.isArray(directSources) && directSources.length > 0) {
        return directSources;
    }

    return undefined;
}

function extractViewModelAvatarSources(viewModel: Record<string, unknown>): unknown {
    const holders: Array<Record<string, unknown> | null> = [
        getNestedRecord(viewModel, 'contentImage'),
        getNestedRecord(viewModel, 'leadingAccessory'),
        getNestedRecord(viewModel, 'metadata', 'lockupMetadataViewModel', 'image'),
        getNestedRecord(viewModel, 'avatar'),
        viewModel
    ];

    for (const holder of holders) {
        const sources = extractSourcesFromAvatarHolder(holder);
        if (sources) {
            return sources;
        }
    }

    return undefined;
}

function collectViewModelMetadataTokens(viewModel: Record<string, unknown>): string[] {
    const tokens: string[] = [];

    const pushSplitTokens = (raw: string): void => {
        const trimmed = raw.trim();
        if (!trimmed) {
            return;
        }
        for (const piece of trimmed.split(/\s*[•·]\s*/)) {
            const clean = piece.trim();
            if (clean) {
                tokens.push(clean);
            }
        }
    };

    const metadataRows = getNestedRecord(
        viewModel,
        'metadata',
        'lockupMetadataViewModel',
        'metadata',
        'contentMetadataViewModel'
    )?.metadataRows;

    if (Array.isArray(metadataRows)) {
        for (const row of metadataRows) {
            if (!isRecord(row) || !Array.isArray(row.metadataParts)) {
                continue;
            }
            for (const part of row.metadataParts) {
                const textVal = isRecord(part) && 'text' in part ? part.text : part;
                pushSplitTokens(readText(textVal));
            }
        }
    }

    pushSplitTokens(readText(viewModel.subtitle));
    pushSplitTokens(readText(viewModel.subscriberCountText));
    pushSplitTokens(readText(viewModel.metadataText));

    return tokens;
}

export function parseChannelViewModel(
    viewModel: unknown,
    origin: string = DEFAULT_YOUTUBE_ORIGIN
): SubscriptionChannel | null {
    if (!isRecord(viewModel)) {
        return null;
    }

    if (
        typeof viewModel.contentType === 'string' &&
        viewModel.contentType !== 'LOCKUP_CONTENT_TYPE_CHANNEL'
    ) {
        return null;
    }

    const isChannelLockup = viewModel.contentType === 'LOCKUP_CONTENT_TYPE_CHANNEL';
    const command = findViewModelCommand(viewModel, isChannelLockup);

    const browseId = command ? getNestedString(command, 'browseEndpoint', 'browseId').trim() : '';
    const contentId = typeof viewModel.contentId === 'string' ? viewModel.contentId.trim() : '';
    const explicitChannelId =
        typeof viewModel.channelId === 'string' ? viewModel.channelId.trim() : '';

    const channelId =
        (browseId.startsWith('UC') ? browseId : '') ||
        (isChannelLockup && contentId.startsWith('UC') ? contentId : '') ||
        (explicitChannelId.startsWith('UC') ? explicitChannelId : '');

    const lockupMeta = getNestedRecord(viewModel, 'metadata', 'lockupMetadataViewModel');
    const title = (readText(lockupMeta?.title) || readText(viewModel.title)).trim();

    if (isChannelLockup) {
        if (!title && !channelId) {
            return null;
        }
    } else if (!channelId || !title) {
        return null;
    }

    const rawPath =
        (command
            ? getNestedString(command, 'browseEndpoint', 'canonicalBaseUrl') ||
              getNestedString(command, 'commandMetadata', 'webCommandMetadata', 'url')
            : '') ||
        (channelId ? `/channel/${channelId}` : '');

    const metaTokens = collectViewModelMetadataTokens(viewModel);
    let handle = '';
    let subscribers = '';

    for (const token of metaTokens) {
        if (!handle && token.startsWith('@')) {
            handle = token;
        } else if (!subscribers && !token.startsWith('@')) {
            subscribers = token;
        }
    }

    if (!handle) {
        handle = safeDecodeHandle(rawPath);
    }

    const avatarSources = extractViewModelAvatarSources(viewModel);
    const avatar = normalizeThumbnailUrl(avatarSources, origin);
    const url = rawPath ? normalizeChannelUrl(rawPath, origin) : '';

    return {
        id: channelId || rawPath || title,
        channelId,
        title: title || handle || channelId,
        handle,
        subscribers,
        avatar,
        url
    };
}

const IGNORED_TRAVERSAL_KEYS: ReadonlySet<string> = new Set([
    'channelRenderer',
    'gridChannelRenderer',
    'compactChannelRenderer',
    'continuationItemRenderer',
    'responseContext',
    'topbar',
    'avatarViewModel',
    'decoratedAvatarViewModel',
    'lockupMetadataViewModel',
    'contentMetadataViewModel'
]);

function recordUnsubscribeEndpoint(
    endpoint: Record<string, unknown>,
    outMap: Map<string, string>,
    fallbackChannelId = ''
): void {
    const params = typeof endpoint.params === 'string' ? endpoint.params.trim() : '';
    if (!params) {
        return;
    }

    const rawChannelIds = Array.isArray(endpoint.channelIds) ? endpoint.channelIds : [];
    let recorded = false;
    for (const rawId of rawChannelIds) {
        if (typeof rawId === 'string') {
            const cleanId = rawId.trim();
            if (cleanId) {
                if (!outMap.has(cleanId)) {
                    outMap.set(cleanId, params);
                }
                recorded = true;
            }
        }
    }

    if (!recorded && fallbackChannelId) {
        const cleanFallback = fallbackChannelId.trim();
        if (cleanFallback && !outMap.has(cleanFallback)) {
            outMap.set(cleanFallback, params);
        }
    }
}

export function collectUnsubscribeParams(
    root: unknown,
    outMap: Map<string, string>,
    fallbackChannelId = ''
): void {
    if (!root || typeof root !== 'object') {
        return;
    }

    const stack: unknown[] = [root];
    while (stack.length > 0) {
        const node = stack.pop();
        if (!node || typeof node !== 'object') {
            continue;
        }

        if (Array.isArray(node)) {
            for (let i = node.length - 1; i >= 0; i--) {
                stack.push(node[i]);
            }
            continue;
        }

        const record = node as Record<string, unknown>;
        if (isRecord(record.unsubscribeEndpoint)) {
            recordUnsubscribeEndpoint(record.unsubscribeEndpoint, outMap, fallbackChannelId);
        }

        for (const key of Object.keys(record)) {
            if (key === 'unsubscribeEndpoint') {
                continue;
            }
            const val = record[key];
            if (val && typeof val === 'object') {
                stack.push(val);
            }
        }
    }
}

export function collectFromTree(
    root: unknown,
    channelsMap: Map<string, SubscriptionChannel>,
    tokensOut: string[],
    origin: string = DEFAULT_YOUTUBE_ORIGIN,
    unsubscribeParamsOut?: Map<string, string>
): void {
    if (!root || typeof root !== 'object') {
        return;
    }

    const stack: unknown[] = [root];

    while (stack.length > 0) {
        const node = stack.pop();
        if (!node || typeof node !== 'object') {
            continue;
        }

        if (Array.isArray(node)) {
            for (let i = node.length - 1; i >= 0; i--) {
                stack.push(node[i]);
            }
            continue;
        }

        const record = node as Record<string, unknown>;

        if (unsubscribeParamsOut && isRecord(record.unsubscribeEndpoint)) {
            recordUnsubscribeEndpoint(record.unsubscribeEndpoint, unsubscribeParamsOut);
        }

        const renderer =
            record.channelRenderer ??
            record.gridChannelRenderer ??
            record.compactChannelRenderer;

        if (renderer) {
            const parsed = parseChannelRenderer(renderer, origin);
            if (parsed) {
                if (!channelsMap.has(parsed.id)) {
                    channelsMap.set(parsed.id, parsed);
                }
                if (unsubscribeParamsOut) {
                    collectUnsubscribeParams(renderer, unsubscribeParamsOut, parsed.channelId);
                }
            }
        }

        if (record.continuationItemRenderer) {
            const token = extractContinuationToken(record.continuationItemRenderer);
            if (token) {
                tokensOut.push(token);
            }
        } else {
            const nextToken = getNestedString(record, 'nextContinuationData', 'continuation');
            if (nextToken) {
                tokensOut.push(nextToken);
            }
        }

        const keys = Object.keys(record);
        for (let i = keys.length - 1; i >= 0; i--) {
            const key = keys[i];
            if (IGNORED_TRAVERSAL_KEYS.has(key)) {
                continue;
            }

            const val = record[key];
            if (!val || typeof val !== 'object') {
                continue;
            }

            if (key.endsWith('ViewModel') && isRecord(val)) {
                const parsedVm = parseChannelViewModel(val, origin);
                if (parsedVm) {
                    if (!channelsMap.has(parsedVm.id)) {
                        channelsMap.set(parsedVm.id, parsedVm);
                    }
                    if (unsubscribeParamsOut) {
                        collectUnsubscribeParams(val, unsubscribeParamsOut, parsedVm.channelId);
                    }
                    continue;
                }
                if (
                    typeof val.contentType === 'string' &&
                    val.contentType !== 'LOCKUP_CONTENT_TYPE_CHANNEL'
                ) {
                    continue;
                }
            }

            stack.push(val);
        }
    }
}

const EMPTY_SUBSCRIPTIONS_MARKERS = [
    'messageRenderer',
    'promoRenderer',
    'feedNudgeRenderer'
] as const;

function hasNonEmptyContents(contents: unknown): boolean {
    if (Array.isArray(contents)) {
        return contents.length > 0;
    }
    if (isRecord(contents)) {
        return Object.keys(contents).length > 0;
    }
    return false;
}

function containsEmptyStateMarker(root: unknown): boolean {
    const stack: unknown[] = [root];

    while (stack.length > 0) {
        const node = stack.pop();
        if (!node || typeof node !== 'object') {
            continue;
        }

        if (Array.isArray(node)) {
            for (let i = 0; i < node.length; i++) {
                stack.push(node[i]);
            }
            continue;
        }

        const record = node as Record<string, unknown>;
        for (const marker of EMPTY_SUBSCRIPTIONS_MARKERS) {
            if (marker in record && Boolean(record[marker])) {
                return true;
            }
        }

        for (const key of Object.keys(record)) {
            const val = record[key];
            if (val && typeof val === 'object') {
                stack.push(val);
            }
        }
    }

    return false;
}

export function isUnrecognizedSubscriptionsPayload(
    initialData: Record<string, unknown>,
    loggedOut: boolean,
    channelsCount: number
): boolean {
    if (loggedOut || channelsCount > 0) {
        return false;
    }

    const contents = initialData.contents;
    if (!hasNonEmptyContents(contents)) {
        return false;
    }

    return !containsEmptyStateMarker(contents);
}
