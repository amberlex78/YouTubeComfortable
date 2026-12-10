import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getChannelPagePath, parseChannelPageId } from '../src/youtube/channel-page-parser';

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

    it('rejects missing metadata and malformed identifiers', () => {
        expect(parseChannelPageId(null)).toBe('');
        expect(parseChannelPageId({ header: page.header })).toBe('');
        expect(parseChannelPageId({ metadata: { channelMetadataRenderer: { externalId: '@TubeGuruji' } } })).toBe('');
    });
});
