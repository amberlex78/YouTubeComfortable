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
import { isYtSignedOut } from './session';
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
    context: SubscriptionsSessionContext | null;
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
    for (const listener of Array.from(listeners)) {
        try {
            listener(snapshot);
        } catch {
            // Isolate subscriber errors so remaining listeners still run.
        }
    }
}

export function subscribeSubscriptions(listener: SubscriptionsListener): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function getCachedSubscriptions(): FetchSubscriptionsResult | null {
    return !isYtSignedOut() && cachedResult ? cloneResultSnapshot(cachedResult) : null;
}

function loggedOutSubscriptions(): FetchSubscriptionsResult {
    return { channels: [], loggedOut: true, truncated: false, unrecognizedFormat: false };
}

export function clearSubscriptionsCache(): void {
    cachedResult = null;
    sessionContext = null;
    inFlightLoad = null;
    mutationRevision++;
}

async function loadSubscriptionsInternal(
    startRevision: number,
    onProgress?: (channels: SubscriptionChannel[]) => void
): Promise<InternalLoadResult> {
    const isStale = (): boolean => startRevision !== mutationRevision || isYtSignedOut();

    const origin = window.location.origin;
    const page = await fetchYouTubeInitialPage(`${origin}/feed/channels`);
    if (!page.ok) {
        throw new Error(page.errorMessage);
    }

    const { initialData, ytcfg } = page;
    if (isLoggedOutResponse(initialData ?? {}, ytcfg)) {
        return { result: loggedOutSubscriptions(), context: null };
    }
    if (!initialData) {
        return {
            result: {
                channels: [],
                loggedOut: false,
                truncated: false,
                unrecognizedFormat: true
            },
            context: null
        };
    }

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
    let interrupted = false;
    while (!isStale() && pendingTokens.length > 0 && pagesLoaded < MAX_CONTINUATION_PAGES) {
        const nextToken = pendingTokens.shift();
        if (!nextToken || visitedTokens.has(nextToken)) {
            continue;
        }
        visitedTokens.add(nextToken);
        pagesLoaded++;

        const contData = await postInnerTubeBrowse({ continuation: nextToken }, ytcfg);
        if (!contData || isStale()) {
            interrupted = true;
            break;
        }
        if (isLoggedOutResponse(contData, {})) {
            return { result: loggedOutSubscriptions(), context: null };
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
    const truncated = interrupted || hasUnvisitedTokens;

    const channels = Array.from(channelsMap.values());
    const unrecognizedFormat = isUnrecognizedSubscriptionsPayload(
        initialData,
        false,
        channels.length
    );

    return {
        result: {
            channels,
            loggedOut: false,
            truncated,
            unrecognizedFormat
        },
        context: {
            ytcfg,
            unsubscribeParams
        }
    };
}

// The native control may update before /feed/channels reflects the change.
export async function confirmSubscriptionChange(
    channelId: string, subscribed: boolean, isCurrent: () => boolean
): Promise<boolean> {
    for (const delay of [0, 600, 1600]) {
        if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
        if (!channelId || !isCurrent() || isYtSignedOut()) return false;
        try {
            const result = await fetchSubscriptions({ forceRefresh: !inFlightLoad });
            if (!isCurrent() || result.loggedOut) return false;
            if (result.unrecognizedFormat || !cachedResult) continue;
            const present = result.channels.some((channel) =>
                channel.channelId === channelId || channel.id === channelId);
            if (present === subscribed && (present || !result.truncated)) return true;
        } catch {
            // Retry transient failures within the same bounded window.
        }
    }
    return false;
}

export async function fetchSubscriptions({
    forceRefresh = false,
    onProgress
}: FetchSubscriptionsOptions = {}): Promise<FetchSubscriptionsResult> {
    if (isYtSignedOut()) {
        clearSubscriptionsCache();
        return loggedOutSubscriptions();
    }
    if (!forceRefresh && inFlightLoad && inFlightLoad.revision === mutationRevision) {
        return inFlightLoad.promise;
    }

    if (!forceRefresh && cachedResult) {
        return cloneResultSnapshot(cachedResult);
    }

    if (forceRefresh) {
        mutationRevision++;
    }
    const startRevision = mutationRevision;
    const loadPromise = loadSubscriptionsInternal(startRevision, onProgress)
        .then(({ result, context }) => {
            if (isYtSignedOut()) {
                clearSubscriptionsCache();
                return loggedOutSubscriptions();
            }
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
    if (isYtSignedOut()) {
        clearSubscriptionsCache();
        return { ok: false, channelId: requestedId, reason: 'loggedOut' };
    }
    const canonicalChannelId = resolveCanonicalChannelId(requestedId);
    if (!canonicalChannelId) {
        return {
            ok: false,
            channelId: requestedId,
            reason: 'invalidChannel'
        };
    }

    const context = sessionContext;
    if (!context?.ytcfg.INNERTUBE_API_KEY || !context.ytcfg.INNERTUBE_CONTEXT) {
        return {
            ok: false,
            channelId: canonicalChannelId,
            reason: 'missingContext'
        };
    }

    const params = context.unsubscribeParams.get(canonicalChannelId);
    const body = buildUnsubscribeRequestBody(canonicalChannelId, params);
    if (!body) {
        return {
            ok: false,
            channelId: canonicalChannelId,
            reason: 'invalidChannel'
        };
    }

    const requestRevision = ++mutationRevision;
    const response = await postInnerTubeUnsubscribe(body, context.ytcfg);
    if (isYtSignedOut() || mutationRevision !== requestRevision) {
        return { ok: false, channelId: canonicalChannelId, reason: 'loggedOut' };
    }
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
        clearSubscriptionsCache();
        notifyListeners(loggedOutSubscriptions());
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

    context.unsubscribeParams.delete(canonicalChannelId);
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
    clearSubscriptionsCache();
    mutationQueue = Promise.resolve();
    inFlightUnsubscribes.clear();
    listeners.clear();
}
