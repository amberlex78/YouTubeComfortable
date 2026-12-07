/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
    collectFromTree,
    extractBalancedJson,
    extractContinuationToken,
    extractYtCfg,
    extractYtInitialData,
    isLoggedOutResponse,
    normalizeChannelUrl,
    normalizeThumbnailUrl,
    parseChannelRenderer,
    readText,
    safeDecodeHandle
} from '../src/deck/subscriptions-parser';
import type { SubscriptionChannel } from '../src/shared/types';
import subscriptionsTree from './fixtures/subscriptions-tree.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const feedChannelsHtml = readFileSync(
    path.join(__dirname, 'fixtures', 'feed-channels.html'),
    'utf8'
);

describe('subscriptions-parser', () => {
    describe('extractBalancedJson', () => {
        it('parses nested JSON objects with braces and escaped quotes inside strings', () => {
            const source = `prefix var data = {"title":"Hello {world} \\"quoted\\" \\\\ path","nested":{"count":3,"brace":"}"}}; trailing`;
            const result = extractBalancedJson(source, source.indexOf('=') + 1);

            expect(result).not.toBeNull();
            expect(result?.value).toEqual({
                title: 'Hello {world} "quoted" \\ path',
                nested: {
                    count: 3,
                    brace: '}'
                }
            });
            expect(source.slice(result?.endIndex)).toBe('; trailing');
        });

        it('returns null when braces are unbalanced or JSON is malformed', () => {
            expect(extractBalancedJson('no braces here', 0)).toBeNull();
            expect(extractBalancedJson('{"unclosed": {"a": 1}', 0)).toBeNull();
            expect(extractBalancedJson('{invalidJson: true}', 0)).toBeNull();
        });
    });

    describe('extractYtInitialData and extractYtCfg', () => {
        it('extracts ytInitialData and merges multiple ytcfg.set calls from HTML fixture', () => {
            const initialData = extractYtInitialData(feedChannelsHtml);
            const ytcfg = extractYtCfg(feedChannelsHtml);

            expect(initialData).not.toBeNull();
            expect(ytcfg.INNERTUBE_API_KEY).toBe('AIzaSyTestKey123');
            expect(ytcfg.INNERTUBE_CLIENT_VERSION).toBe('2.20261207.01.00');
            expect(ytcfg.SESSION_INDEX).toBe(0);
            expect(ytcfg.INNERTUBE_CONTEXT?.client?.hl).toBe('uk');
            expect(isLoggedOutResponse(initialData!, ytcfg)).toBe(false);

            const map = new Map<string, SubscriptionChannel>();
            const tokens: string[] = [];
            collectFromTree(initialData, map, tokens);

            expect(map.size).toBe(1);
            expect(map.get('UC_TEST_1')).toEqual({
                id: 'UC_TEST_1',
                channelId: 'UC_TEST_1',
                title: 'Перший Канал',
                handle: '@first_channel',
                subscribers: '120 тис. підписників',
                avatar: 'https://yt3.ggpht.com/ytc/first_176.jpg',
                url: 'https://www.youtube.com/@first_channel'
            });
        });

        it('supports alternative window["ytInitialData"] and window[\'ytInitialData\'] assignments', () => {
            const htmlDoubleQuotes = `<script>window["ytInitialData"] = {"ok": true};</script>`;
            const htmlSingleQuotes = `<script>window['ytInitialData'] = {"ok": "single"};</script>`;
            const htmlCompact = `<script>var ytInitialData={"ok":1};</script>`;

            expect(extractYtInitialData(htmlDoubleQuotes)).toEqual({ ok: true });
            expect(extractYtInitialData(htmlSingleQuotes)).toEqual({ ok: 'single' });
            expect(extractYtInitialData(htmlCompact)).toEqual({ ok: 1 });
            expect(extractYtInitialData('<html><body>Empty</body></html>')).toBeNull();
        });
    });

    describe('readText, normalizeThumbnailUrl, normalizeChannelUrl, safeDecodeHandle', () => {
        it('reads text from YouTube text shapes', () => {
            expect(readText('Plain')).toBe('Plain');
            expect(readText({ simpleText: 'Simple' })).toBe('Simple');
            expect(readText({ content: 'Content' })).toBe('Content');
            expect(readText({ runs: [{ text: '100 тис.' }, { text: ' підписників' }] })).toBe(
                '100 тис. підписників'
            );
            expect(readText(null)).toBe('');
            expect(readText({})).toBe('');
        });

        it('normalizes protocol-relative, root-relative, and absolute thumbnail URLs', () => {
            expect(
                normalizeThumbnailUrl([
                    { url: '//yt3.ggpht.com/small.jpg', width: 48 },
                    { url: '//yt3.ggpht.com/medium.jpg', width: 88 },
                    { url: '//yt3.ggpht.com/large.jpg', width: 176 }
                ])
            ).toBe('https://yt3.ggpht.com/medium.jpg');

            // Falls back to the last thumbnail if none has width >= 88
            expect(
                normalizeThumbnailUrl(
                    [{ url: '/avatars/fallback.png', width: 64 }],
                    'https://www.youtube.com'
                )
            ).toBe('https://www.youtube.com/avatars/fallback.png');

            expect(normalizeThumbnailUrl([])).toBe('');
            expect(normalizeThumbnailUrl(null)).toBe('');
        });

        it('normalizes relative /@handle, /channel/UC..., and full channel URLs', () => {
            expect(normalizeChannelUrl('/@SomeChannel')).toBe(
                'https://www.youtube.com/@SomeChannel'
            );
            expect(normalizeChannelUrl('/channel/UC123456')).toBe(
                'https://www.youtube.com/channel/UC123456'
            );
            expect(normalizeChannelUrl('@NoLeadingSlash', 'https://youtube.com/')).toBe(
                'https://youtube.com/@NoLeadingSlash'
            );
            expect(normalizeChannelUrl('https://www.youtube.com/@FullUrl')).toBe(
                'https://www.youtube.com/@FullUrl'
            );
            expect(normalizeChannelUrl('   ')).toBe('');
        });

        it('decodes URL-encoded @handles safely', () => {
            expect(safeDecodeHandle('/@%D0%A3%D0%BA%D1%80%D0%B0%D1%97%D0%BD%D0%B0/videos')).toBe(
                '@Україна'
            );
            expect(safeDecodeHandle('/channel/UC123')).toBe('');
        });
    });

    describe('collectFromTree and parseChannelRenderer', () => {
        it('collects channels across renderer types, deduplicates by ID, and extracts continuation tokens', () => {
            const channelsMap = new Map<string, SubscriptionChannel>();
            const tokens: string[] = [];

            collectFromTree(subscriptionsTree, channelsMap, tokens);

            expect(Array.from(channelsMap.keys())).toEqual([
                'UC_ALPHA_001',
                'UC_BETA_002',
                'UC_GAMMA_003'
            ]);

            expect(channelsMap.get('UC_ALPHA_001')).toEqual({
                id: 'UC_ALPHA_001',
                channelId: 'UC_ALPHA_001',
                title: 'Alpha Tech',
                handle: '@alphatech',
                subscribers: '250 тис. підписників',
                avatar: 'https://yt3.ggpht.com/alpha-88.png',
                url: 'https://www.youtube.com/@alphatech'
            });

            expect(channelsMap.get('UC_BETA_002')).toEqual({
                id: 'UC_BETA_002',
                channelId: 'UC_BETA_002',
                title: 'Бета Медіа',
                handle: '@бета',
                subscribers: '42 тис. підписників',
                avatar: 'https://yt3.ggpht.com/beta-128.png',
                url: 'https://www.youtube.com/@%D0%B1%D0%B5%D1%82%D0%B0'
            });

            expect(channelsMap.get('UC_GAMMA_003')).toEqual({
                id: 'UC_GAMMA_003',
                channelId: 'UC_GAMMA_003',
                title: 'Gamma Live',
                handle: '@gammalive',
                subscribers: '10 тис. підписників',
                avatar: 'https://www.youtube.com/img/gamma-small.png',
                url: 'https://www.youtube.com/channel/UC_GAMMA_003'
            });

            expect(tokens).toEqual(['CONT_TOKEN_PAGE_2', 'CONT_TOKEN_EXECUTOR_3']);
        });

        it('extracts legacy nextContinuationData tokens and ignores empty renderers', () => {
            const channelsMap = new Map<string, SubscriptionChannel>();
            const tokens: string[] = [];

            collectFromTree(
                {
                    continuations: [{ nextContinuationData: { continuation: 'LEGACY_TOKEN' } }],
                    channelRenderer: {}
                },
                channelsMap,
                tokens
            );

            expect(channelsMap.size).toBe(0);
            expect(tokens).toEqual(['LEGACY_TOKEN']);
            expect(parseChannelRenderer(null)).toBeNull();
            expect(extractContinuationToken({})).toBe('');
        });
    });
});
