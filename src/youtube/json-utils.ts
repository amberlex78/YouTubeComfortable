export const DEFAULT_YOUTUBE_ORIGIN = 'https://www.youtube.com';

export interface BalancedJsonResult {
    value: Record<string, unknown>;
    endIndex: number;
}

export interface YtCfgClientContext {
    clientVersion?: string;
    visitorData?: string;
    [key: string]: unknown;
}

export interface YtCfgInnerTubeContext {
    client?: YtCfgClientContext;
    [key: string]: unknown;
}

export interface YtCfgData {
    INNERTUBE_API_KEY?: string;
    INNERTUBE_CONTEXT?: YtCfgInnerTubeContext;
    INNERTUBE_CONTEXT_CLIENT_NAME?: number | string;
    INNERTUBE_CLIENT_VERSION?: string;
    SESSION_INDEX?: number | string;
    DELEGATED_SESSION_ID?: string;
    VISITOR_DATA?: string;
    LOGGED_IN?: boolean;
    [key: string]: unknown;
}

interface ThumbnailCandidate {
    url?: unknown;
    width?: unknown;
    height?: unknown;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function getNestedRecord(
    source: Record<string, unknown>,
    ...path: string[]
): Record<string, unknown> | null {
    let current: unknown = source;
    for (const key of path) {
        if (!isRecord(current)) {
            return null;
        }
        current = current[key];
    }
    return isRecord(current) ? current : null;
}

export function getNestedString(source: Record<string, unknown>, ...path: string[]): string {
    if (path.length === 0) {
        return '';
    }
    const parentPath = path.slice(0, -1);
    const lastKey = path[path.length - 1];
    const parent = parentPath.length > 0 ? getNestedRecord(source, ...parentPath) : source;
    if (!parent) {
        return '';
    }
    const val = parent[lastKey];
    return typeof val === 'string' ? val : '';
}

export function extractBalancedJson(
    source: string,
    searchFromIndex: number
): BalancedJsonResult | null {
    const startBrace = source.indexOf('{', searchFromIndex);
    if (startBrace === -1) {
        return null;
    }

    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = startBrace; i < source.length; i++) {
        const ch = source[i];

        if (inString) {
            if (escaped) {
                escaped = false;
            } else if (ch === '\\') {
                escaped = true;
            } else if (ch === '"') {
                inString = false;
            }
            continue;
        }

        if (ch === '"') {
            inString = true;
        } else if (ch === '{') {
            depth++;
        } else if (ch === '}') {
            depth--;
            if (depth === 0) {
                try {
                    const parsed: unknown = JSON.parse(source.slice(startBrace, i + 1));
                    if (isRecord(parsed)) {
                        return {
                            value: parsed,
                            endIndex: i + 1
                        };
                    }
                    return null;
                } catch {
                    return null;
                }
            }
        }
    }

    return null;
}

export function extractYtInitialData(html: string): Record<string, unknown> | null {
    const markers = [
        'var ytInitialData =',
        'var ytInitialData=',
        'window["ytInitialData"] =',
        "window['ytInitialData'] =",
        'ytInitialData ='
    ];

    for (const marker of markers) {
        const idx = html.indexOf(marker);
        if (idx !== -1) {
            const parsed = extractBalancedJson(html, idx + marker.length);
            if (parsed) {
                return parsed.value;
            }
        }
    }

    return null;
}

export function extractYtCfg(html: string): YtCfgData {
    const cfg: YtCfgData = {};
    const marker = 'ytcfg.set(';
    let cursor = 0;

    while (cursor < html.length) {
        const idx = html.indexOf(marker, cursor);
        if (idx === -1) {
            break;
        }
        const parsed = extractBalancedJson(html, idx + marker.length);
        if (parsed) {
            Object.assign(cfg, parsed.value);
            cursor = parsed.endIndex;
        } else {
            cursor = idx + marker.length;
        }
    }

    return cfg;
}

export function readText(field: unknown): string {
    if (!field) {
        return '';
    }
    if (typeof field === 'string') {
        return field;
    }
    if (!isRecord(field)) {
        return '';
    }
    if (typeof field.simpleText === 'string') {
        return field.simpleText;
    }
    if (typeof field.content === 'string') {
        return field.content;
    }
    if (isRecord(field.attributedString) && typeof field.attributedString.content === 'string') {
        return field.attributedString.content;
    }
    if (Array.isArray(field.runs)) {
        return field.runs
            .map((run) => (isRecord(run) && typeof run.text === 'string' ? run.text : ''))
            .join('');
    }
    return '';
}

export function normalizeThumbnailUrl(
    thumbnails: unknown,
    origin: string = DEFAULT_YOUTUBE_ORIGIN
): string {
    if (!Array.isArray(thumbnails) || thumbnails.length === 0) {
        return '';
    }

    const items = thumbnails as ThumbnailCandidate[];
    const chosen =
        items.find((t) => (typeof t?.width === 'number' ? t.width : 0) >= 88) ??
        items[items.length - 1];

    const raw = typeof chosen?.url === 'string' ? chosen.url.trim() : '';
    if (!raw) {
        return '';
    }
    if (raw.startsWith('//')) {
        return `https:${raw}`;
    }
    if (raw.startsWith('/')) {
        return `${origin.replace(/\/+$/, '')}${raw}`;
    }
    return raw;
}

export function normalizeChannelUrl(
    rawPath: string,
    origin: string = DEFAULT_YOUTUBE_ORIGIN
): string {
    const trimmed = rawPath.trim();
    if (!trimmed) {
        return '';
    }
    if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
    }
    if (trimmed.startsWith('//')) {
        return `https:${trimmed}`;
    }
    const base = origin.replace(/\/+$/, '');
    return `${base}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`;
}

export function safeDecodeHandle(rawPath: string): string {
    if (!rawPath || !rawPath.startsWith('/@')) {
        return '';
    }
    const segment = rawPath.slice(1).split('/')[0];
    try {
        return decodeURIComponent(segment);
    } catch {
        return segment;
    }
}

export function extractContinuationToken(continuationItemRenderer: unknown): string {
    if (!isRecord(continuationItemRenderer)) {
        return '';
    }
    const endpoint = getNestedRecord(continuationItemRenderer, 'continuationEndpoint');
    if (!endpoint) {
        return '';
    }

    const directToken = getNestedString(endpoint, 'continuationCommand', 'token');
    if (directToken) {
        return directToken;
    }

    const executor = getNestedRecord(endpoint, 'commandExecutorCommand');
    const commands = executor?.commands;
    if (Array.isArray(commands)) {
        for (const cmd of commands) {
            if (isRecord(cmd)) {
                const cmdToken = getNestedString(cmd, 'continuationCommand', 'token');
                if (cmdToken) {
                    return cmdToken;
                }
            }
        }
    }

    return '';
}

export function isLoggedOutResponse(
    initialData: Record<string, unknown>,
    ytcfg: YtCfgData
): boolean {
    if (ytcfg.LOGGED_IN === false) {
        return true;
    }
    const webCtx = getNestedRecord(initialData, 'responseContext', 'mainAppWebResponseContext');
    return webCtx?.loggedOut === true;
}
