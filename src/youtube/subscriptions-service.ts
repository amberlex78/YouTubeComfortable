import type {
    FetchSubscriptionsOptions,
    FetchSubscriptionsResult,
    SubscriptionChannel
} from '../shared/types';
import { postInnerTubeBrowse } from './innertube-client';
import {
    extractYtCfg,
    extractYtInitialData,
    isLoggedOutResponse
} from './json-utils';
import {
    collectFromTree,
    isUnrecognizedSubscriptionsPayload
} from './subscriptions-parser';

const MAX_CONTINUATION_PAGES = 20;

let cachedResult: FetchSubscriptionsResult | null = null;
let inFlightPromise: Promise<FetchSubscriptionsResult> | null = null;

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
            const contData = await postInnerTubeBrowse({ continuation: nextToken }, ytcfg);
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

    const hasUnvisitedTokens = pendingTokens.some(
        (token) => Boolean(token) && !visitedTokens.has(token)
    );
    const truncated = pagesLoaded >= MAX_CONTINUATION_PAGES && hasUnvisitedTokens;

    const channels = Array.from(channelsMap.values());
    const effectiveLoggedOut = Boolean(loggedOut && channels.length === 0);
    const unrecognizedFormat = isUnrecognizedSubscriptionsPayload(
        initialData,
        effectiveLoggedOut,
        channels.length
    );

    return {
        channels,
        loggedOut: effectiveLoggedOut,
        truncated,
        unrecognizedFormat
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
