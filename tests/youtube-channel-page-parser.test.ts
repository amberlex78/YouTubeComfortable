import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
    findChannelIdForPage,
    getChannelPagePath,
    getChannelShortsBasePath,
    getShortsExemptFeedPage,
    isChannelShortsRedirectGuard,
    parseChannelPageId,
    resolveChannelShortsRedirect
} from '../src/youtube/channel-page-parser';

const page = JSON.parse(readFileSync(new URL('./fixtures/channel-page-wiz.json', import.meta.url), 'utf8'));

describe('channel page identity', () => {
    it.each([
        ['/@TubeGuruji', '/@TubeGuruji'],
        ['/@TubeGuruji/videos', '/@TubeGuruji'],
        ['/channel/UC33Tc4FCgd_to314_b2hNTg/streams', '/channel/UC33Tc4FCgd_to314_b2hNTg'],
        ['/c/example/about', '/c/example'],
        ['/user/example/playlists', '/user/example'],
        ['/watch', null],
        ['/feed/channels', null],
        ['/channel', null],
        ['/@', null]
    ])('resolves %s to %s', (path, expected) => {
        expect(getChannelPagePath(path)).toBe(expected);
    });

    it('reads the canonical ID without relying on header actions', () => {
        expect(parseChannelPageId(page)).toBe('UC33Tc4FCgd_to314_b2hNTg');
    });

    it('matches the open channel by ID, handle, or known alias across its tabs', () => {
        const channelId = 'UC33Tc4FCgd_to314_b2hNTg';
        const channels = [
            { channelId: 'other', handle: '', url: 'https://[invalid' },
            { channelId, handle: '@Тест', url: 'https://www.youtube.com/c/Example' }
        ];
        expect(findChannelIdForPage(`/channel/${channelId}/streams`, channels)).toBe(channelId);
        expect(findChannelIdForPage('/@%D1%82%D0%B5%D1%81%D1%82/videos', channels)).toBe(channelId);
        expect(findChannelIdForPage('/c/Example/about', channels)).toBe(channelId);
        expect(findChannelIdForPage('/@different', channels)).toBeUndefined();
        expect(findChannelIdForPage('/feed/subscriptions', channels)).toBeUndefined();
    });

    it('rejects missing metadata and malformed identifiers', () => {
        expect(parseChannelPageId(null)).toBe('');
        expect(parseChannelPageId({ header: page.header })).toBe('');
        expect(parseChannelPageId({ metadata: { channelMetadataRenderer: { externalId: '@TubeGuruji' } } })).toBe('');
    });

    it.each([
        ['/@TubeGuruji/shorts', '/@TubeGuruji'],
        ['/@TubeGuruji/shorts/', '/@TubeGuruji'],
        ['/@shorts/shorts', '/@shorts'],
        ['/channel/UC33Tc4FCgd_to314_b2hNTg/shorts', '/channel/UC33Tc4FCgd_to314_b2hNTg'],
        ['/c/example/shorts', '/c/example'],
        ['/c/shorts/shorts', '/c/shorts'],
        ['/user/shorts/shorts/', '/user/shorts'],
        ['/@shorts', null],
        ['/c/shorts', null],
        ['/user/shorts', null],
        ['/@TubeGuruji/videos', null],
        ['/shorts/abc123XYZ', null],
        ['/feed/history', null]
    ])('identifies channel Shorts tab route %s -> %s', (pathname, expected) => {
        expect(getChannelShortsBasePath(pathname)).toBe(expected);
    });

    it('redirects channel Shorts tab straight to the channel root and prevents redirect loops', () => {
        const first = resolveChannelShortsRedirect('/@Creator/shorts', null, 1_000);
        expect(first).toEqual({
            targetPath: '/@Creator',
            nextGuard: { base: '/@Creator', ts: 1_000 }
        });

        // Bounce back within 4 s stops redirecting so it never loops
        const halted = resolveChannelShortsRedirect('/@Creator/shorts', first.nextGuard, 2_500);
        expect(halted).toEqual({ targetPath: null, nextGuard: null });

        // Guard expires after 4 s or for another channel
        expect(resolveChannelShortsRedirect('/@Creator/shorts', first.nextGuard, 6_000).targetPath)
            .toBe('/@Creator');
        expect(resolveChannelShortsRedirect('/@Other/shorts', first.nextGuard, 1_500).targetPath)
            .toBe('/@Other');
    });

    it('validates redirect guards and Shorts-exempt personal feed paths', () => {
        expect(isChannelShortsRedirectGuard({ base: '/@a', ts: 1 })).toBe(true);
        expect(isChannelShortsRedirectGuard({ base: '/@a', ts: '1' })).toBe(false);
        expect(isChannelShortsRedirectGuard(null)).toBe(false);

        expect(getShortsExemptFeedPage('/feed/history')).toBe('history');
        expect(getShortsExemptFeedPage('/feed/history/')).toBe('history');
        expect(getShortsExemptFeedPage('/feed/you')).toBe('you');
        expect(getShortsExemptFeedPage('/feed/you/')).toBe('you');
        expect(getShortsExemptFeedPage('/feed/library')).toBe('you');
        expect(getShortsExemptFeedPage('/playlist', '?list=WL')).toBe('personal-playlist');
        expect(getShortsExemptFeedPage('/playlist/', '?app=desktop&list=LL')).toBe('personal-playlist');
        expect(getShortsExemptFeedPage('/playlist', '?list=PL123456')).toBeNull();
        expect(getShortsExemptFeedPage('/playlist')).toBeNull();
        expect(getShortsExemptFeedPage('/feed/subscriptions')).toBeNull();
    });
});
