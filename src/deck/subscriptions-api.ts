import type {
    FetchSubscriptionsOptions,
    FetchSubscriptionsResult,
    SubscriptionChannel
} from '../shared/types';
import {
    collectFromTree,
    extractYtCfg,
    extractYtInitialData,
    isLoggedOutResponse,
    type YtCfgData
} from './subscriptions-parser';

const MAX_CONTINUATION_PAGES = 20;

let cachedResult: FetchSubscriptionsResult | null = null;
let inFlightPromise: Promise<FetchSubscriptionsResult> | null = null;

function getCookie(name: string): string {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = document.cookie.match(new RegExp('(?:^|;\\s*)' + escaped + '=([^;]*)'));
    return match ? decodeURIComponent(match[1]) : '';
}

async function buildInnerTubeHeaders(ytcfg: YtCfgData): Promise<Record<string, string>> {
    const origin = window.location.origin;
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Origin': origin,
        'X-Youtube-Client-Name': String(ytcfg.INNERTUBE_CONTEXT_CLIENT_NAME || 1),
        'X-Youtube-Client-Version': String(
            ytcfg.INNERTUBE_CLIENT_VERSION ||
                ytcfg.INNERTUBE_CONTEXT?.client?.clientVersion ||
                '2.20250101.00.00'
        ),
        'X-Goog-AuthUser': String(ytcfg.SESSION_INDEX ?? 0)
    };

    if (ytcfg.DELEGATED_SESSION_ID) {
        headers['X-Goog-PageId'] = String(ytcfg.DELEGATED_SESSION_ID);
    }

    const visitorData = ytcfg.VISITOR_DATA || ytcfg.INNERTUBE_CONTEXT?.client?.visitorData;
    if (visitorData) {
        headers['X-Goog-Visitor-Id'] = String(visitorData);
    }

    const sapisid =
        getCookie('SAPISID') ||
        getCookie('__Secure-3PAPISID') ||
        getCookie('__Secure-1PAPISID');

    if (sapisid && window.crypto?.subtle) {
        const ts = Math.floor(Date.now() / 1000);
        const raw = `${ts} ${sapisid} ${origin}`;
        const digest = await window.crypto.subtle.digest(
            'SHA-1',
            new TextEncoder().encode(raw)
        );
        const hex = Array.from(new Uint8Array(digest))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('');
        headers['Authorization'] = `SAPISIDHASH ${ts}_${hex}`;
    }

    return headers;
}

async function fetchContinuationPage(
    token: string,
    ytcfg: YtCfgData
): Promise<Record<string, unknown> | null> {
    const apiKey = ytcfg.INNERTUBE_API_KEY;
    const context = ytcfg.INNERTUBE_CONTEXT;
    if (!apiKey || !context) {
        return null;
    }

    const headers = await buildInnerTubeHeaders(ytcfg);
    const url = `${window.location.origin}/youtubei/v1/browse?key=${encodeURIComponent(apiKey)}&prettyPrint=false`;

    const response = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
            context,
            continuation: token
        })
    });

    if (!response.ok) {
        return null;
    }

    const data: unknown = await response.json();
    return data !== null && typeof data === 'object' && !Array.isArray(data)
        ? (data as Record<string, unknown>)
        : null;
}

async function loadSubscriptionsInternal(
    onProgress?: (channels: SubscriptionChannel[]) => void
): Promise<FetchSubscriptionsResult> {
    const origin = window.location.origin;
    const feedUrl = `${origin}/feed/channels`;
    const response = await fetch(feedUrl, {
        method: 'GET',
        credentials: 'include',
        headers: {
            Accept: 'text/html,application/xhtml+xml'
        }
    });

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }

    const html = await response.text();
    const initialData = extractYtInitialData(html);
    const ytcfg = extractYtCfg(html);

    if (!initialData) {
        throw new Error('Не вдалося розпізнати дані сторінки YouTube.');
    }

    const loggedOut = isLoggedOutResponse(initialData, ytcfg);

    const channelsMap = new Map<string, SubscriptionChannel>();
    const pendingTokens: string[] = [];
    const visitedTokens = new Set<string>();

    collectFromTree(initialData.contents ?? initialData, channelsMap, pendingTokens, origin);

    if (typeof onProgress === 'function' && channelsMap.size > 0) {
        onProgress(Array.from(channelsMap.values()));
    }

    let pagesLoaded = 0;
    while (pendingTokens.length > 0 && pagesLoaded < MAX_CONTINUATION_PAGES) {
        const nextToken = pendingTokens.shift();
        if (!nextToken || visitedTokens.has(nextToken)) {
            continue;
        }
        visitedTokens.add(nextToken);
        pagesLoaded++;

        try {
            const contData = await fetchContinuationPage(nextToken, ytcfg);
            if (!contData) {
                break;
            }
            const newTokens: string[] = [];
            collectFromTree(
                contData.onResponseReceivedActions ??
                    contData.onResponseReceivedEndpoints ??
                    contData.continuationContents ??
                    contData,
                channelsMap,
                newTokens,
                origin
            );
            for (const t of newTokens) {
                if (!visitedTokens.has(t)) {
                    pendingTokens.push(t);
                }
            }
            if (typeof onProgress === 'function') {
                onProgress(Array.from(channelsMap.values()));
            }
        } catch {
            // Якщо дозавантаження наступної порції не вдалося — повертаємо вже зібрані канали
            break;
        }
    }

    const channels = Array.from(channelsMap.values());
    return {
        channels,
        loggedOut: Boolean(loggedOut && channels.length === 0)
    };
}

export async function fetchSubscriptions({
    forceRefresh = false,
    onProgress
}: FetchSubscriptionsOptions = {}): Promise<FetchSubscriptionsResult> {
    if (!forceRefresh && cachedResult) {
        return cachedResult;
    }

    if (inFlightPromise) {
        return inFlightPromise;
    }

    inFlightPromise = loadSubscriptionsInternal(onProgress)
        .then((result) => {
            cachedResult = result.channels.length > 0 ? result : null;
            return result;
        })
        .finally(() => {
            inFlightPromise = null;
        });

    return inFlightPromise;
}

export function clearSubscriptionsCache(): void {
    cachedResult = null;
}
