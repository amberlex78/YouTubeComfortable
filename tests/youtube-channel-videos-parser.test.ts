import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
    buildChannelVideosUrl,
    isUnrecognizedChannelVideosPayload,
    parseChannelVideosResponse
} from '../src/youtube/channel-videos-parser';

function loadJsonFixture(name: string): unknown {
    const filePath = resolve(process.cwd(), 'tests/fixtures', name);
    return JSON.parse(readFileSync(filePath, 'utf-8'));
}

describe('channel-videos-parser', () => {
    it('normalizes channel URLs into canonical /videos endpoints', () => {
        expect(
            buildChannelVideosUrl({
                channelId: 'UC123',
                handle: '@serhii',
                url: 'https://www.youtube.com/@serhii/featured?sub_confirmation=1'
            })
        ).toBe('https://www.youtube.com/@serhii/videos');

        expect(
            buildChannelVideosUrl({
                channelId: 'UC123',
                handle: '@serhii',
                url: 'https://www.youtube.com/@serhii/videos/'
            })
        ).toBe('https://www.youtube.com/@serhii/videos');

        expect(
            buildChannelVideosUrl({
                channelId: 'UC123',
                handle: 'serhii',
                url: ''
            })
        ).toBe('https://www.youtube.com/@serhii/videos');

        expect(
            buildChannelVideosUrl({
                channelId: 'UC_FALLBACK',
                handle: '',
                url: ''
            })
        ).toBe('https://www.youtube.com/channel/UC_FALLBACK/videos');

        expect(
            buildChannelVideosUrl({
                channelId: '',
                handle: '',
                url: ''
            })
        ).toBe('');
    });

    it('parses classic Polymer channel videos, filters duplicates/shorts, and extracts continuation', () => {
        const payload = loadJsonFixture('channel-videos-polymer.json');
        const result = parseChannelVideosResponse(payload);

        expect(result.continuationToken).toBe('POLYMER_CONT_TOKEN_1');
        expect(result.videos).toHaveLength(2);

        expect(result.videos[0]).toEqual({
            videoId: 'vidClassic01',
            title: 'Справжню причину відмови вам не розкажуть',
            url: 'https://www.youtube.com/watch?v=vidClassic01',
            thumbnail: 'https://i.ytimg.com/vi/vidClassic01/hqdefault.jpg?w=336',
            durationText: '18:43',
            viewCountText: '31 тис. переглядів',
            publishedTimeText: '4 дн. тому'
        });

        expect(result.videos[1]).toEqual({
            videoId: 'vidGrid02',
            title: 'Grid Fallback Video',
            url: 'https://www.youtube.com/watch?v=vidGrid02',
            thumbnail: 'https://i.ytimg.com/vi/vidGrid02/mqdefault.jpg',
            durationText: '31:44',
            viewCountText: '45K views',
            publishedTimeText: '10 days ago'
        });

        expect(isUnrecognizedChannelVideosPayload(payload, result)).toBe(false);
    });

    it('parses modern Wiz lockupViewModel continuation payloads and skips playlists/shorts', () => {
        const payload = loadJsonFixture('channel-videos-wiz.json');
        const result = parseChannelVideosResponse(payload);

        expect(result.continuationToken).toBe('WIZ_CONT_TOKEN_2');
        expect(result.videos).toEqual([
            {
                videoId: 'vidWiz01',
                title: 'Що Claude принципово не вміє робити',
                url: 'https://www.youtube.com/watch?v=vidWiz01',
                thumbnail: 'https://i.ytimg.com/vi/vidWiz01/mqdefault.jpg',
                durationText: '22:40',
                viewCountText: '29 тис. переглядів',
                publishedTimeText: '2 тиж. тому'
            }
        ]);

        expect(isUnrecognizedChannelVideosPayload(payload, result)).toBe(false);
    });

    it('treats legitimate empty channel tabs as recognized empty state, and unknown JSON as unrecognized', () => {
        const emptyTabPayload = {
            contents: {
                twoColumnBrowseResultsRenderer: {
                    tabs: [
                        {
                            tabRenderer: {
                                selected: true,
                                content: {
                                    richGridRenderer: {
                                        contents: [{ messageRenderer: { text: { simpleText: 'No videos' } } }]
                                    }
                                }
                            }
                        }
                    ]
                }
            }
        };
        const emptyParsed = parseChannelVideosResponse(emptyTabPayload);
        expect(emptyParsed.videos).toEqual([]);
        expect(isUnrecognizedChannelVideosPayload(emptyTabPayload, emptyParsed)).toBe(false);

        const unknownPayload = { unexpectedRoot: { items: [1, 2, 3] } };
        const unknownParsed = parseChannelVideosResponse(unknownPayload);
        expect(unknownParsed.videos).toEqual([]);
        expect(isUnrecognizedChannelVideosPayload(unknownPayload, unknownParsed)).toBe(true);
        expect(isUnrecognizedChannelVideosPayload(null, unknownParsed)).toBe(true);
    });

    it('strips newer channel tabs (releases, courses, podcasts, store, search) when building /videos URL', () => {
        for (const tab of ['releases', 'courses', 'podcasts', 'store', 'search']) {
            expect(
                buildChannelVideosUrl({
                    channelId: 'UCtest',
                    handle: '',
                    url: `https://www.youtube.com/@creator/${tab}`
                })
            ).toBe('https://www.youtube.com/@creator/videos');
        }
    });
});
