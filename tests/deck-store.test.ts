import { describe, expect, it } from 'vitest';
import {
    addChannelColumn,
    filterSubscriptionChannels,
    hasChannelColumn,
    markVideoWatched,
    moveChannelColumn,
    removeChannelColumn,
    unmarkVideoWatched
} from '../src/deck/deck-store';
import { MAX_WATCHED_VIDEO_IDS } from '../src/shared/storage-schema';
import type { DeckState, SubscriptionChannel } from '../src/shared/types';

const SAMPLE_CHANNELS: readonly SubscriptionChannel[] = [
    {
        id: 'UC_ALPHA',
        channelId: 'UC_ALPHA',
        title: 'Alpha Tech',
        handle: '@alphatech',
        subscribers: '250 тис. підписників',
        avatar: 'https://yt3.ggpht.com/alpha.jpg',
        url: 'https://www.youtube.com/@alphatech'
    },
    {
        id: 'UC_BETA',
        channelId: 'UC_BETA',
        title: 'Бета Медіа',
        handle: '@beta_ua',
        subscribers: '42 тис. підписників',
        avatar: 'https://yt3.ggpht.com/beta.jpg',
        url: 'https://www.youtube.com/@beta_ua'
    },
    {
        id: 'UC_GAMMA',
        channelId: 'UC_GAMMA',
        title: 'Gamma Live',
        handle: '@gammalive',
        subscribers: '10 тис. підписників',
        avatar: '',
        url: 'https://www.youtube.com/channel/UC_GAMMA'
    }
];

function createEmptyState(): DeckState {
    return {
        columns: [],
        watchedVideoIds: []
    };
}

describe('deck/deck-store', () => {
    describe('filterSubscriptionChannels', () => {
        it('returns a shallow copy of all channels when query is empty or whitespace', () => {
            const all = filterSubscriptionChannels(SAMPLE_CHANNELS, '   ');
            expect(all).toEqual(SAMPLE_CHANNELS);
            expect(all).not.toBe(SAMPLE_CHANNELS);
        });

        it('filters channels case-insensitively by title and @handle', () => {
            expect(
                filterSubscriptionChannels(SAMPLE_CHANNELS, 'БЕТА').map((ch) => ch.channelId)
            ).toEqual(['UC_BETA']);

            expect(
                filterSubscriptionChannels(SAMPLE_CHANNELS, '@ALPHA').map((ch) => ch.channelId)
            ).toEqual(['UC_ALPHA']);

            expect(
                filterSubscriptionChannels(SAMPLE_CHANNELS, 'beta_ua').map((ch) => ch.channelId)
            ).toEqual(['UC_BETA']);

            expect(filterSubscriptionChannels(SAMPLE_CHANNELS, 'невідомий')).toEqual([]);
        });
    });

    describe('column management (hasChannelColumn, addChannelColumn, removeChannelColumn, moveChannelColumn)', () => {
        it('adds unique columns immutably with sequential order and detects duplicates', () => {
            const s0 = createEmptyState();
            expect(hasChannelColumn(s0, 'UC_ALPHA')).toBe(false);
            expect(hasChannelColumn(s0, '   ')).toBe(false);

            const s1 = addChannelColumn(s0, SAMPLE_CHANNELS[0]);
            const s2 = addChannelColumn(s1, SAMPLE_CHANNELS[1]);
            const s2Dup = addChannelColumn(s2, SAMPLE_CHANNELS[0]);

            expect(s0.columns).toHaveLength(0);
            expect(s2Dup).toBe(s2);
            expect(hasChannelColumn(s2, 'UC_ALPHA')).toBe(true);
            expect(hasChannelColumn(s2, 'UC_BETA')).toBe(true);
            expect(hasChannelColumn(s2, 'UC_GAMMA')).toBe(false);

            expect(s2.columns).toEqual([
                {
                    id: 'UC_ALPHA',
                    channelId: 'UC_ALPHA',
                    title: 'Alpha Tech',
                    handle: '@alphatech',
                    avatar: 'https://yt3.ggpht.com/alpha.jpg',
                    url: 'https://www.youtube.com/@alphatech',
                    order: 0
                },
                {
                    id: 'UC_BETA',
                    channelId: 'UC_BETA',
                    title: 'Бета Медіа',
                    handle: '@beta_ua',
                    avatar: 'https://yt3.ggpht.com/beta.jpg',
                    url: 'https://www.youtube.com/@beta_ua',
                    order: 1
                }
            ]);
        });

        it('removes columns and reindexes remaining column orders to 0..N-1', () => {
            let state = createEmptyState();
            for (const ch of SAMPLE_CHANNELS) {
                state = addChannelColumn(state, ch);
            }

            expect(removeChannelColumn(state, 'UNKNOWN_ID')).toBe(state);
            expect(removeChannelColumn(state, '')).toBe(state);

            const afterRemove = removeChannelColumn(state, 'UC_ALPHA');
            expect(afterRemove.columns.map((c) => ({ id: c.id, order: c.order }))).toEqual([
                { id: 'UC_BETA', order: 0 },
                { id: 'UC_GAMMA', order: 1 }
            ]);
            // Original state remains untouched
            expect(state.columns).toHaveLength(3);
        });

        it('moves columns forward and backward while reindexing order', () => {
            let state = createEmptyState();
            for (const ch of SAMPLE_CHANNELS) {
                state = addChannelColumn(state, ch);
            }

            const movedForward = moveChannelColumn(state, 'UC_ALPHA', 'UC_GAMMA');
            expect(movedForward.columns.map((c) => ({ id: c.id, order: c.order }))).toEqual([
                { id: 'UC_BETA', order: 0 },
                { id: 'UC_GAMMA', order: 1 },
                { id: 'UC_ALPHA', order: 2 }
            ]);

            const movedBackward = moveChannelColumn(movedForward, 'UC_ALPHA', 'UC_BETA');
            expect(movedBackward.columns.map((c) => ({ id: c.id, order: c.order }))).toEqual([
                { id: 'UC_ALPHA', order: 0 },
                { id: 'UC_BETA', order: 1 },
                { id: 'UC_GAMMA', order: 2 }
            ]);

            expect(moveChannelColumn(state, 'UC_ALPHA', 'UC_ALPHA')).toBe(state);
            expect(moveChannelColumn(state, 'UC_ALPHA', 'NON_EXISTENT')).toBe(state);
        });
    });

    describe('watched videos (markVideoWatched, unmarkVideoWatched)', () => {
        it('marks and unmarks video IDs immutably without duplicates', () => {
            const s0 = createEmptyState();
            const s1 = markVideoWatched(s0, '  vid_01  ');
            const s2 = markVideoWatched(s1, 'vid_02');
            const s2Dup = markVideoWatched(s2, 'vid_01');
            const s2Empty = markVideoWatched(s2, '   ');

            expect(s0.watchedVideoIds).toEqual([]);
            expect(s2.watchedVideoIds).toEqual(['vid_01', 'vid_02']);
            expect(s2Dup).toBe(s2);
            expect(s2Empty).toBe(s2);

            const s3 = unmarkVideoWatched(s2, 'vid_01');
            expect(s3.watchedVideoIds).toEqual(['vid_02']);
            expect(unmarkVideoWatched(s3, 'missing_vid')).toBe(s3);
            expect(unmarkVideoWatched(s3, '')).toBe(s3);
        });

        it('enforces MAX_WATCHED_VIDEO_IDS limit when marking new watched videos', () => {
            const fullIds = Array.from(
                { length: MAX_WATCHED_VIDEO_IDS },
                (_, idx) => `v-${idx}`
            );
            const fullState: DeckState = {
                columns: [],
                watchedVideoIds: fullIds
            };

            const next = markVideoWatched(fullState, 'v-newest');
            expect(next.watchedVideoIds).toHaveLength(MAX_WATCHED_VIDEO_IDS);
            expect(next.watchedVideoIds[0]).toBe('v-1');
            expect(next.watchedVideoIds[MAX_WATCHED_VIDEO_IDS - 1]).toBe('v-newest');
        });
    });
});
