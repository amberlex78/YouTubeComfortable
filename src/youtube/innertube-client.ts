import {
    extractYtCfg,
    extractYtInitialData,
    isRecord,
    type YtCfgData
} from './json-utils';
import { buildSapisidAuthorizationHeader, type SapisidCookies } from './sapisid';

const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;

export type InitialPageFetchResult =
    | {
          ok: true;
          initialData: Record<string, unknown> | null;
          ytcfg: YtCfgData;
      }
    | {
          ok: false;
          errorMessage: string;
      };

function startRequestTimeout(timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS): {
    signal: AbortSignal | undefined;
    cleanup: () => void;
} {
    if (typeof AbortController === 'undefined') {
        return { signal: undefined, cleanup: () => {} };
    }
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
    return {
        signal: controller.signal,
        cleanup: () => globalThis.clearTimeout(timer)
    };
}

function readCookie(name: string): string {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
    if (!match) {
        return '';
    }
    try {
        return decodeURIComponent(match[1]);
    } catch {
        return match[1];
    }
}

function readSapisidCookies(): SapisidCookies {
    return {
        sapisid: readCookie('SAPISID'),
        sapisid1p: readCookie('__Secure-1PAPISID'),
        sapisid3p: readCookie('__Secure-3PAPISID')
    };
}

async function sha1HexWebCrypto(input: string): Promise<string> {
    const digest = await window.crypto.subtle.digest(
        'SHA-1',
        new TextEncoder().encode(input)
    );
    return Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
}

export async function fetchYouTubeInitialPage(url: string): Promise<InitialPageFetchResult> {
    const { signal, cleanup } = startRequestTimeout();
    try {
        const response = await fetch(url, {
            method: 'GET',
            credentials: 'include',
            signal,
            headers: {
                Accept: 'text/html,application/xhtml+xml'
            }
        });

        if (!response.ok) {
            return {
                ok: false,
                errorMessage: `HTTP ${response.status}`
            };
        }

        const html = await response.text();
        return {
            ok: true,
            initialData: extractYtInitialData(html),
            ytcfg: extractYtCfg(html)
        };
    } catch (err) {
        return {
            ok: false,
            errorMessage: err instanceof Error ? err.message : 'Network error'
        };
    } finally {
        cleanup();
    }
}

export async function buildInnerTubeHeaders(
    ytcfg: YtCfgData
): Promise<Record<string, string>> {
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

    if (window.crypto?.subtle) {
        const authHeader = await buildSapisidAuthorizationHeader(
            readSapisidCookies(),
            origin,
            Math.floor(Date.now() / 1000),
            sha1HexWebCrypto
        );
        if (authHeader) {
            headers['Authorization'] = authHeader;
        }
    }

    return headers;
}

async function postInnerTubeEndpoint(
    endpointPath: string,
    body: Record<string, unknown>,
    ytcfg: YtCfgData
): Promise<Record<string, unknown> | null> {
    const apiKey = ytcfg.INNERTUBE_API_KEY;
    const context = ytcfg.INNERTUBE_CONTEXT;
    if (!apiKey || !context) {
        return null;
    }

    const { signal, cleanup } = startRequestTimeout();
    try {
        const headers = await buildInnerTubeHeaders(ytcfg);
        const url = `${window.location.origin}/youtubei/v1/${endpointPath}?key=${encodeURIComponent(apiKey)}&prettyPrint=false`;
        const response = await fetch(url, {
            method: 'POST',
            credentials: 'include',
            signal,
            headers,
            body: JSON.stringify({
                context,
                ...body
            })
        });

        if (!response.ok) {
            return null;
        }

        const data: unknown = await response.json();
        return isRecord(data) ? data : null;
    } catch {
        return null;
    } finally {
        cleanup();
    }
}

export async function postInnerTubeBrowse(
    body: Record<string, unknown>,
    ytcfg: YtCfgData
): Promise<Record<string, unknown> | null> {
    return postInnerTubeEndpoint('browse', body, ytcfg);
}

export async function postInnerTubeUnsubscribe(
    body: Record<string, unknown>,
    ytcfg: YtCfgData
): Promise<Record<string, unknown> | null> {
    return postInnerTubeEndpoint('subscription/unsubscribe', body, ytcfg);
}
