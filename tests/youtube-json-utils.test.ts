/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
    extractBalancedJson,
    extractContinuationToken,
    extractYtCfg,
    extractYtInitialData,
    getNestedRecord,
    getNestedString,
    isLoggedOutResponse,
    isRecord,
    normalizeChannelUrl,
    normalizeThumbnailUrl,
    readText,
    safeDecodeHandle
} from '../src/youtube/json-utils';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const feedChannelsHtml = readFileSync(
    path.join(__dirname, 'fixtures', 'feed-channels.html'),
    'utf8'
);

describe('youtube/json-utils', () => {
    it('checks plain records and safely reads nested records/strings', () => {
        expect(isRecord({ a: 1 })).toBe(true);
        expect(isRecord(null)).toBe(false);
        expect(isRecord([1, 2])).toBe(false);
        expect(isRecord('str')).toBe(false);

        const sample = { a: { b: { c: 'hello', d: 42 } } };
        expect(getNestedRecord(sample, 'a', 'b')).toEqual({ c: 'hello', d: 42 });
        expect(getNestedRecord(sample, 'a', 'missing')).toBeNull();
        expect(getNestedString(sample, 'a', 'b', 'c')).toBe('hello');
        expect(getNestedString(sample, 'a', 'b', 'd')).toBe('');
        expect(getNestedString(sample)).toBe('');
    });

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

        it('returns null when braces are unbalanced, non-object, or malformed JSON', () => {
            expect(extractBalancedJson('no braces here', 0)).toBeNull();
            expect(extractBalancedJson('{"unclosed": {"a": 1}', 0)).toBeNull();
            expect(extractBalancedJson('{invalidJson: true}', 0)).toBeNull();
        });
    });

    describe('extractYtInitialData, extractYtCfg, and isLoggedOutResponse', () => {
        it('extracts ytInitialData and merges multiple ytcfg.set calls from HTML fixture', () => {
            const initialData = extractYtInitialData(feedChannelsHtml);
            const ytcfg = extractYtCfg(feedChannelsHtml);

            expect(initialData).not.toBeNull();
            expect(ytcfg.INNERTUBE_API_KEY).toBe('AIzaSyTestKey123');
            expect(ytcfg.INNERTUBE_CLIENT_VERSION).toBe('2.20261207.01.00');
            expect(ytcfg.SESSION_INDEX).toBe(0);
            expect(ytcfg.INNERTUBE_CONTEXT?.client?.hl).toBe('uk');
            expect(isLoggedOutResponse(initialData!, ytcfg)).toBe(false);
        });

        it('supports alternative ytInitialData assignments and detects logged-out state', () => {
            expect(
                extractYtInitialData(`<script>window["ytInitialData"] = {"ok": true};</script>`)
            ).toEqual({ ok: true });
            expect(
                extractYtInitialData(`<script>window['ytInitialData'] = {"ok": "single"};</script>`)
            ).toEqual({ ok: 'single' });
            expect(
                extractYtInitialData(`<script>var ytInitialData={"ok":1};</script>`)
            ).toEqual({ ok: 1 });
            expect(extractYtInitialData('<html><body>Empty</body></html>')).toBeNull();

            expect(isLoggedOutResponse({}, { LOGGED_IN: false })).toBe(true);
            expect(
                isLoggedOutResponse(
                    {
                        responseContext: {
                            mainAppWebResponseContext: { loggedOut: true }
                        }
                    },
                    {}
                )
            ).toBe(true);
        });
    });

    describe('readText, normalizeThumbnailUrl, normalizeChannelUrl, safeDecodeHandle, extractContinuationToken', () => {
        it('reads text from classic Polymer and Wiz ViewModel text shapes', () => {
            expect(readText('Plain')).toBe('Plain');
            expect(readText({ simpleText: 'Simple' })).toBe('Simple');
            expect(readText({ content: 'Content' })).toBe('Content');
            expect(readText({ attributedString: { content: 'Attributed' } })).toBe('Attributed');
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

            expect(
                normalizeThumbnailUrl(
                    [{ url: '/avatars/fallback.png', width: 64 }],
                    'https://www.youtube.com/'
                )
            ).toBe('https://www.youtube.com/avatars/fallback.png');

            expect(normalizeThumbnailUrl([])).toBe('');
            expect(normalizeThumbnailUrl(null)).toBe('');
        });

        it('normalizes relative /@handle, /channel/UC..., protocol-relative, and full URLs', () => {
            expect(normalizeChannelUrl('/@SomeChannel')).toBe(
                'https://www.youtube.com/@SomeChannel'
            );
            expect(normalizeChannelUrl('/channel/UC123456')).toBe(
                'https://www.youtube.com/channel/UC123456'
            );
            expect(normalizeChannelUrl('@NoLeadingSlash', 'https://youtube.com/')).toBe(
                'https://youtube.com/@NoLeadingSlash'
            );
            expect(normalizeChannelUrl('//www.youtube.com/@ProtoRel')).toBe(
                'https://www.youtube.com/@ProtoRel'
            );
            expect(normalizeChannelUrl('https://www.youtube.com/@FullUrl')).toBe(
                'https://www.youtube.com/@FullUrl'
            );
            expect(normalizeChannelUrl('   ')).toBe('');
        });

        it('decodes URL-encoded @handles safely and extracts direct/executor continuation tokens', () => {
            expect(safeDecodeHandle('/@%D0%A3%D0%BA%D1%80%D0%B0%D1%97%D0%BD%D0%B0/videos')).toBe(
                '@Україна'
            );
            expect(safeDecodeHandle('/channel/UC123')).toBe('');

            expect(
                extractContinuationToken({
                    continuationEndpoint: {
                        continuationCommand: { token: 'DIRECT_TOKEN' }
                    }
                })
            ).toBe('DIRECT_TOKEN');

            expect(
                extractContinuationToken({
                    continuationEndpoint: {
                        commandExecutorCommand: {
                            commands: [
                                { clickTrackingParams: 'x' },
                                { continuationCommand: { token: 'EXEC_TOKEN' } }
                            ]
                        }
                    }
                })
            ).toBe('EXEC_TOKEN');

            expect(extractContinuationToken({})).toBe('');
        });
    });
});
