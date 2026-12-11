import type { SubscriptionChannel } from '../shared/types';
import { getNestedString, safeDecodeHandle } from './json-utils';

export function getChannelPagePath(pathname: string): string | null {
    const match = pathname.match(/^\/(?:@[^/]+|(?:channel|c|user)\/[^/]+)(?=\/|$)/);
    return match?.[0] ?? null;
}

export function findChannelIdForPage(
    pathname: string, channels: readonly Pick<SubscriptionChannel, 'channelId' | 'handle' | 'url'>[]
): string | undefined {
    const path = getChannelPagePath(pathname);
    if (!path) return;
    if (path.startsWith('/channel/')) return path.slice('/channel/'.length);

    const handle = safeDecodeHandle(path).toLowerCase();
    return channels.find((channel) =>
        (handle && channel.handle.toLowerCase() === handle) ||
        (URL.canParse(channel.url) && getChannelPagePath(new URL(channel.url).pathname) === path)
    )?.channelId;
}

export function parseChannelPageId(data: Record<string, unknown> | null): string {
    const id = data ? getNestedString(data, 'metadata', 'channelMetadataRenderer', 'externalId') : '';
    return /^UC[\w-]{22}$/.test(id) ? id : '';
}
