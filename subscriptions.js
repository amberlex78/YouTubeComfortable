(() => {
    const MAX_CONTINUATION_PAGES = 20;

    let cachedResult = null;
    let inFlightPromise = null;

    function extractBalancedJson(source, searchFromIndex) {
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
                        return {
                            value: JSON.parse(source.slice(startBrace, i + 1)),
                            endIndex: i + 1
                        };
                    } catch {
                        return null;
                    }
                }
            }
        }

        return null;
    }

    function extractYtInitialData(html) {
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
                if (parsed && parsed.value) {
                    return parsed.value;
                }
            }
        }

        return null;
    }

    function extractYtCfg(html) {
        const cfg = {};
        const marker = 'ytcfg.set(';
        let cursor = 0;

        while (cursor < html.length) {
            const idx = html.indexOf(marker, cursor);
            if (idx === -1) {
                break;
            }
            const parsed = extractBalancedJson(html, idx + marker.length);
            if (parsed && parsed.value && typeof parsed.value === 'object') {
                Object.assign(cfg, parsed.value);
                cursor = parsed.endIndex;
            } else {
                cursor = idx + marker.length;
            }
        }

        return cfg;
    }

    function readText(field) {
        if (!field) {
            return '';
        }
        if (typeof field === 'string') {
            return field;
        }
        if (typeof field.simpleText === 'string') {
            return field.simpleText;
        }
        if (typeof field.content === 'string') {
            return field.content;
        }
        if (Array.isArray(field.runs)) {
            return field.runs.map((run) => run?.text || '').join('');
        }
        return '';
    }

    function normalizeThumbnailUrl(thumbnails) {
        if (!Array.isArray(thumbnails) || thumbnails.length === 0) {
            return '';
        }

        const chosen = thumbnails.find((t) => (t?.width || 0) >= 88) || thumbnails[thumbnails.length - 1];
        const raw = chosen?.url || '';
        if (!raw) {
            return '';
        }
        if (raw.startsWith('//')) {
            return 'https:' + raw;
        }
        if (raw.startsWith('/')) {
            return window.location.origin + raw;
        }
        return raw;
    }

    function safeDecodeHandle(rawPath) {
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

    function parseChannelRenderer(renderer) {
        if (!renderer || typeof renderer !== 'object') {
            return null;
        }

        const channelId = renderer.channelId || renderer.navigationEndpoint?.browseEndpoint?.browseId || '';
        const title = readText(renderer.title).trim();
        if (!title && !channelId) {
            return null;
        }

        const rawPath =
            renderer.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl ||
            renderer.navigationEndpoint?.commandMetadata?.webCommandMetadata?.url ||
            (channelId ? `/channel/${channelId}` : '');

        const textA = readText(renderer.subscriberCountText).trim();
        const textB = readText(renderer.videoCountText).trim();

        let handle = '';
        let subscribers = '';

        if (textA.startsWith('@')) {
            handle = textA;
            subscribers = textB;
        } else if (textB.startsWith('@')) {
            handle = textB;
            subscribers = textA;
        } else {
            handle = safeDecodeHandle(rawPath);
            subscribers = textA;
        }

        const avatar = normalizeThumbnailUrl(
            renderer.thumbnail?.thumbnails || renderer.avatar?.thumbnails
        );

        const url = rawPath
            ? (rawPath.startsWith('http')
                ? rawPath
                : `${window.location.origin}${rawPath.startsWith('/') ? rawPath : '/' + rawPath}`)
            : '';

        return {
            id: channelId || rawPath || title,
            channelId,
            title: title || handle || channelId,
            handle,
            subscribers,
            avatar,
            url
        };
    }

    function extractContinuationToken(continuationItemRenderer) {
        const endpoint = continuationItemRenderer?.continuationEndpoint;
        if (!endpoint) {
            return '';
        }
        if (endpoint.continuationCommand?.token) {
            return endpoint.continuationCommand.token;
        }
        const commands = endpoint.commandExecutorCommand?.commands;
        if (Array.isArray(commands)) {
            for (const cmd of commands) {
                if (cmd?.continuationCommand?.token) {
                    return cmd.continuationCommand.token;
                }
            }
        }
        return '';
    }

    function collectFromTree(root, channelsMap, tokensOut) {
        if (!root || typeof root !== 'object') {
            return;
        }

        const stack = [root];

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

            const renderer =
                node.channelRenderer ||
                node.gridChannelRenderer ||
                node.compactChannelRenderer;

            if (renderer) {
                const parsed = parseChannelRenderer(renderer);
                if (parsed && !channelsMap.has(parsed.id)) {
                    channelsMap.set(parsed.id, parsed);
                }
            }

            if (node.continuationItemRenderer) {
                const token = extractContinuationToken(node.continuationItemRenderer);
                if (token) {
                    tokensOut.push(token);
                }
            } else if (node.nextContinuationData?.continuation) {
                tokensOut.push(node.nextContinuationData.continuation);
            }

            const keys = Object.keys(node);
            for (let i = keys.length - 1; i >= 0; i--) {
                const key = keys[i];
                if (
                    key === 'channelRenderer' ||
                    key === 'gridChannelRenderer' ||
                    key === 'compactChannelRenderer' ||
                    key === 'continuationItemRenderer' ||
                    key === 'responseContext' ||
                    key === 'topbar'
                ) {
                    continue;
                }
                const val = node[key];
                if (val && typeof val === 'object') {
                    stack.push(val);
                }
            }
        }
    }

    function getCookie(name) {
        const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const match = document.cookie.match(new RegExp('(?:^|;\\s*)' + escaped + '=([^;]*)'));
        return match ? decodeURIComponent(match[1]) : '';
    }

    async function buildInnerTubeHeaders(ytcfg) {
        const origin = window.location.origin;
        const headers = {
            'Content-Type': 'application/json',
            'X-Origin': origin,
            'X-Youtube-Client-Name': String(ytcfg?.INNERTUBE_CONTEXT_CLIENT_NAME || 1),
            'X-Youtube-Client-Version': String(
                ytcfg?.INNERTUBE_CLIENT_VERSION ||
                ytcfg?.INNERTUBE_CONTEXT?.client?.clientVersion ||
                '2.20250101.00.00'
            ),
            'X-Goog-AuthUser': String(ytcfg?.SESSION_INDEX ?? 0)
        };

        if (ytcfg?.DELEGATED_SESSION_ID) {
            headers['X-Goog-PageId'] = String(ytcfg.DELEGATED_SESSION_ID);
        }

        const visitorData = ytcfg?.VISITOR_DATA || ytcfg?.INNERTUBE_CONTEXT?.client?.visitorData;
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

    async function fetchContinuationPage(token, ytcfg) {
        const apiKey = ytcfg?.INNERTUBE_API_KEY;
        const context = ytcfg?.INNERTUBE_CONTEXT;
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

        return response.json();
    }

    async function loadSubscriptionsInternal(onProgress) {
        const feedUrl = `${window.location.origin}/feed/channels`;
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

        const loggedOut =
            ytcfg?.LOGGED_IN === false ||
            initialData?.responseContext?.mainAppWebResponseContext?.loggedOut === true;

        const channelsMap = new Map();
        const pendingTokens = [];
        const visitedTokens = new Set();

        collectFromTree(initialData.contents || initialData, channelsMap, pendingTokens);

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
                const newTokens = [];
                collectFromTree(
                    contData.onResponseReceivedActions ||
                    contData.onResponseReceivedEndpoints ||
                    contData.continuationContents ||
                    contData,
                    channelsMap,
                    newTokens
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

    async function fetchSubscriptions({ forceRefresh = false, onProgress } = {}) {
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

    function clearCache() {
        cachedResult = null;
    }

    window.YTComfortableSubscriptions = {
        fetchSubscriptions,
        clearCache
    };
})();
