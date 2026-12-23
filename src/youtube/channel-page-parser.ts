import type { SubscriptionChannel } from '../shared/types';
import { getNestedString, safeDecodeHandle } from './json-utils';

export interface ChannelShortsRedirectGuard {
    base: string;
    ts: number;
}

export interface ChannelShortsRedirectDecision {
    targetPath: string | null;
    nextGuard: ChannelShortsRedirectGuard | null;
}

export function getChannelPagePath(pathname: string): string | null {
    const match = pathname.match(/^\/(?:@[^/]+|(?:channel|c|user)\/[^/]+)(?=\/|$)/i);
    return match?.[0] ?? null;
}

export function getChannelShortsBasePath(pathname: string): string | null {
    const base = getChannelPagePath(pathname);
    if (!base) return null;
    const rest = pathname.slice(base.length);
    return /^\/shorts\/?$/i.test(rest) ? base : null;
}

export function isChannelShortsRedirectGuard(value: unknown): value is ChannelShortsRedirectGuard {
    if (!value || typeof value !== 'object') return false;
    const candidate = value as Record<string, unknown>;
    return typeof candidate.base === 'string' && typeof candidate.ts === 'number';
}

export function resolveChannelShortsRedirect(
    pathname: string,
    guard: ChannelShortsRedirectGuard | null,
    now: number,
    guardWindowMs = 4000
): ChannelShortsRedirectDecision {
    const channelBase = getChannelShortsBasePath(pathname);
    if (!channelBase) {
        return { targetPath: null, nextGuard: null };
    }

    if (guard && guard.base === channelBase && now - guard.ts < guardWindowMs) {
        return { targetPath: null, nextGuard: null };
    }

    return {
        targetPath: channelBase,
        nextGuard: { base: channelBase, ts: now }
    };
}

export type ShortsExemptFeedPage = 'history' | 'you' | 'personal-playlist';

export function getShortsExemptFeedPage(pathname: string, search = ''): ShortsExemptFeedPage | null {
    if (/^\/feed\/history\/?$/i.test(pathname)) return 'history';
    if (/^\/feed\/(?:you|library)\/?$/i.test(pathname)) return 'you';
    if (/^\/playlist\/?$/i.test(pathname)) {
        const list = new URLSearchParams(search).get('list');
        if (list === 'WL' || list === 'LL') return 'personal-playlist';
    }
    return null;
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
