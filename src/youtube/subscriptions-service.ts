import type {
    FetchSubscriptionsOptions,
    FetchSubscriptionsResult,
    SubscriptionChannel,
    UnsubscribeChannelResult
} from '../shared/types';
import {
    fetchYouTubeInitialPage,
    postInnerTubeBrowse,
    postInnerTubeUnsubscribe
} from './innertube-client';
import { isLoggedOutResponse, type YtCfgData } from './json-utils';
import {
    buildUnsubscribeRequestBody,
    parseUnsubscribeResponse
} from './subscriptions-mutation-parser';
import {
    collectFromTree,
    isUnrecognizedSubscriptionsPayload
} from './subscriptions-parser';

const MAX_CONTINUATION_PAGES = 20;

export type SubscriptionsListener = (result: FetchSubscriptionsResult) => void;

interface SubscriptionsSessionContext {
    ytcfg: YtCfgData;
    unsubscribeParams: Map<string, string>;
}

interface InternalLoadResult {
    result: FetchSubscriptionsResult;
    context: SubscriptionsSessionContext;
}

interface InFlightLoad {
    promise: Promise<FetchSubscriptionsResult>;
    revision: number;
}

let cachedResult: FetchSubscriptionsResult | null = null;
let sessionContext: SubscriptionsSessionContext | null = null;
let inFlightLoad: InFlightLoad | null = null;
let mutationRevision = 0;
let mutationQueue: Promise<void> = Promise.resolve();
const inFlightUnsubscribes = new Map<string, Promise<UnsubscribeChannelResult>>();
const listeners = new Set<SubscriptionsListener>();

function cloneResultSnapshot(result: FetchSubscriptionsResult): FetchSubscriptionsResult {
    return {
        ...result,
        channels: [...result.channels]
    };
}

function notifyListeners(result: FetchSubscriptionsResult): void {
    const snapshot = cloneResultSnapshot(result);
    for (const listener of listeners) {
        listener(snapshot);
    }
}

export function subscribeSubscriptions(listener: SubscriptionsListener): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function getCachedSubscriptions(): FetchSubscriptionsResult | null {
    return cachedResult ? cloneResultSnapshot(cachedResult) : null;
}

async function loadSubscriptionsInternal(
    startRevision: number,
    onProgress?: (channels: SubscriptionChannel[]) => void
): Promise<InternalLoadResult> {
    const isStale = (): boolean => startRevision !== mutationRevision;

    const origin = window.location.origin;
    const page = await fetchYouTubeInitialPage(`${origin}/feed/channels`);
    if (!page.ok) {
        throw new Error(page.errorMessage);
    }

    const { initialData, ytcfg } = page;
    if (!initialData) {
        throw new Error('Не вдалося розпізнати дані сторінки YouTube.');
    }

    const loggedOut = isLoggedOutResponse(initialData, ytcfg);

    const channelsMap = new Map<string, SubscriptionChannel>();
    const unsubscribeParams = new Map<string, string>();
    const pendingTokens: string[] = [];
    const visitedTokens = new Set<string>();

    collectFromTree(
        initialData.contents ?? initialData,
        channelsMap,
        pendingTokens,
        origin,
        unsubscribeParams
    );

    if (!isStale() && typeof onProgress === 'function' && channelsMap.size > 0) {
        onProgress(Array.from(channelsMap.values()));
    }

    let pagesLoaded = 0;
    while (!isStale() && pendingTokens.length > 0 && pagesLoaded < MAX_CONTINUATION_PAGES) {
        const nextToken = pendingTokens.shift();
        if (!nextToken || visitedTokens.has(nextToken)) {
            continue;
        }
        visitedTokens.add(nextToken);
        pagesLoaded++;

        const contData = await postInnerTubeBrowse({ continuation: nextToken }, ytcfg);
        if (!contData || isStale()) {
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
            origin,
            unsubscribeParams
        );
        for (const t of newTokens) {
            if (!visitedTokens.has(t)) {
                pendingTokens.push(t);
            }
        }
        if (!isStale() && typeof onProgress === 'function') {
            onProgress(Array.from(channelsMap.values()));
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
        result: {
            channels,
            loggedOut: effectiveLoggedOut,
            truncated,
            unrecognizedFormat
        },
        context: {
            ytcfg,
            unsubscribeParams
        }
    };
}

export async function fetchSubscriptions({
    forceRefresh = false,
    onProgress
}: FetchSubscriptionsOptions = {}): Promise<FetchSubscriptionsResult> {
    if (!forceRefresh && cachedResult) {
        return cloneResultSnapshot(cachedResult);
    }

    if (!forceRefresh && inFlightLoad && inFlightLoad.revision === mutationRevision) {
        return inFlightLoad.promise;
    }

    const startRevision = mutationRevision;
    const loadPromise = loadSubscriptionsInternal(startRevision, onProgress)
        .then(({ result, context }) => {
            if (startRevision !== mutationRevision) {
                return cachedResult
                    ? cloneResultSnapshot(cachedResult)
                    : {
                          channels: [],
                          loggedOut: false,
                          truncated: false,
                          unrecognizedFormat: false
                      };
            }

            const shouldCache = !result.loggedOut && !result.unrecognizedFormat;
            cachedResult = shouldCache ? result : null;
            sessionContext = shouldCache ? context : null;
            notifyListeners(result);
            return cloneResultSnapshot(result);
        })
        .finally(() => {
            if (inFlightLoad?.promise === loadPromise) {
                inFlightLoad = null;
            }
        });

    inFlightLoad = {
        promise: loadPromise,
        revision: startRevision
    };

    return loadPromise;
}

function resolveCanonicalChannelId(targetId: string): string {
    if (!cachedResult) {
        return targetId;
    }
    const found = cachedResult.channels.find(
        (ch) => ch.channelId === targetId || ch.id === targetId
    );
    if (!found) {
        return targetId;
    }
    return found.channelId.trim();
}

async function executeUnsubscribeInternal(
    requestedId: string
): Promise<UnsubscribeChannelResult> {
    const canonicalChannelId = resolveCanonicalChannelId(requestedId);
    if (!canonicalChannelId) {
        return {
            ok: false,
            channelId: requestedId,
            reason: 'invalidChannel'
        };
    }

    if (
        !sessionContext ||
        !sessionContext.ytcfg.INNERTUBE_API_KEY ||
        !sessionContext.ytcfg.INNERTUBE_CONTEXT
    ) {
        return {
            ok: false,
            channelId: canonicalChannelId,
            reason: 'missingContext'
        };
    }

    const params = sessionContext.unsubscribeParams.get(canonicalChannelId);
    const body = buildUnsubscribeRequestBody(canonicalChannelId, params);
    if (!body) {
        return {
            ok: false,
            channelId: canonicalChannelId,
            reason: 'invalidChannel'
        };
    }

    mutationRevision++;
    const response = await postInnerTubeUnsubscribe(body, sessionContext.ytcfg);
    mutationRevision++;

    if (!response) {
        return {
            ok: false,
            channelId: canonicalChannelId,
            reason: 'networkError'
        };
    }

    const parsed = parseUnsubscribeResponse(response, canonicalChannelId);
    if (parsed.loggedOut) {
        return {
            ok: false,
            channelId: canonicalChannelId,
            reason: 'loggedOut'
        };
    }

    if (!parsed.confirmed) {
        return {
            ok: false,
            channelId: canonicalChannelId,
            reason: 'unconfirmed'
        };
    }

    sessionContext.unsubscribeParams.delete(canonicalChannelId);
    if (cachedResult) {
        const nextChannels = cachedResult.channels.filter(
            (ch) => ch.channelId !== canonicalChannelId && ch.id !== requestedId
        );
        if (nextChannels.length !== cachedResult.channels.length) {
            cachedResult = {
                ...cachedResult,
                channels: nextChannels
            };
            notifyListeners(cachedResult);
        }
    }

    return {
        ok: true,
        channelId: canonicalChannelId
    };
}

export function unsubscribeFromChannel(rawChannelId: string): Promise<UnsubscribeChannelResult> {
    const cleanId = rawChannelId.trim();
    if (!cleanId) {
        return Promise.resolve({
            ok: false,
            channelId: '',
            reason: 'invalidChannel'
        });
    }

    const existing = inFlightUnsubscribes.get(cleanId);
    if (existing) {
        return existing;
    }

    const taskPromise = new Promise<UnsubscribeChannelResult>((resolve) => {
        mutationQueue = mutationQueue
            .then(() => executeUnsubscribeInternal(cleanId))
            .then(resolve, () => {
                resolve({
                    ok: false,
                    channelId: cleanId,
                    reason: 'networkError'
                });
            });
    }).finally(() => {
        inFlightUnsubscribes.delete(cleanId);
    });

    inFlightUnsubscribes.set(cleanId, taskPromise);
    return taskPromise;
}

export function resetSubscriptionsServiceState(): void {
    cachedResult = null;
    sessionContext = null;
    inFlightLoad = null;
    mutationRevision++;
    mutationQueue = Promise.resolve();
    inFlightUnsubscribes.clear();
    listeners.clear();
}
