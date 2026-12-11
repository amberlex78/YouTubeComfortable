import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findChannelIdForPage, getChannelPagePath, parseChannelPageId } from '../src/youtube/channel-page-parser';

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
});
