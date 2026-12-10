import { getNestedString } from './json-utils';

export function getChannelPagePath(pathname: string): string | null {
    const match = pathname.match(/^\/(?:@[^/]+|(?:channel|c|user)\/[^/]+)(?=\/|$)/);
    return match?.[0] ?? null;
}

export function parseChannelPageId(data: Record<string, unknown> | null): string {
    const id = data ? getNestedString(data, 'metadata', 'channelMetadataRenderer', 'externalId') : '';
    return /^UC[\w-]{22}$/.test(id) ? id : '';
}
