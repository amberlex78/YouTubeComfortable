import { isLoggedOutResponse, isRecord } from './json-utils';

export interface ParsedUnsubscribeResponse {
    confirmed: boolean;
    loggedOut: boolean;
}

export function buildUnsubscribeRequestBody(
    channelId: string,
    params?: string
): Record<string, unknown> | null {
    const cleanChannelId = channelId.trim();
    if (!cleanChannelId) {
        return null;
    }

    const cleanParams = typeof params === 'string' ? params.trim() : '';
    if (cleanParams) {
        return {
            channelIds: [cleanChannelId],
            params: cleanParams
        };
    }

    return {
        channelIds: [cleanChannelId]
    };
}

export function parseUnsubscribeResponse(
    payload: unknown,
    expectedChannelId: string
): ParsedUnsubscribeResponse {
    const cleanExpectedId = expectedChannelId.trim();
    if (!cleanExpectedId || !isRecord(payload)) {
        return {
            confirmed: false,
            loggedOut: false
        };
    }

    const loggedOut = isLoggedOutResponse(payload, {});
    if (loggedOut || isRecord(payload.error)) {
        return {
            confirmed: false,
            loggedOut
        };
    }

    let sawUnsubscribedMatch = false;
    const stack: unknown[] = [payload];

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
        if (isRecord(record.updateSubscribeButtonAction)) {
            const action = record.updateSubscribeButtonAction;
            const actionChannelId =
                typeof action.channelId === 'string' ? action.channelId.trim() : '';

            if (actionChannelId === cleanExpectedId) {
                if (action.subscribed === true) {
                    return {
                        confirmed: false,
                        loggedOut: false
                    };
                }
                if (action.subscribed === false) {
                    sawUnsubscribedMatch = true;
                }
            }
        }

        for (const key of Object.keys(record)) {
            if (key === 'updateSubscribeButtonAction' || key === 'responseContext') {
                continue;
            }
            const val = record[key];
            if (val && typeof val === 'object') {
                stack.push(val);
            }
        }
    }

    return {
        confirmed: sawUnsubscribedMatch,
        loggedOut: false
    };
}

export function isUnsubscribeConfirmed(payload: unknown, expectedChannelId: string): boolean {
    return parseUnsubscribeResponse(payload, expectedChannelId).confirmed;
}
