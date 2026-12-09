import { describe, expect, it } from 'vitest';
import {
    addChannelColumn,
    filterSubscriptionChannels,
    hasChannelColumn,
    moveChannelColumn,
    removeChannelColumn,
    resolveSubscriptionChannelId,
    shiftChannelColumn
} from '../src/deck/deck-store';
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
        id: '/@gammalive',
        channelId: '',
        title: 'Gamma Live',
        handle: '@gammalive',
        subscribers: '10 тис. підписників',
        avatar: '',
        url: 'https://www.youtube.com/@gammalive'
    }
];

function createEmptyState(): DeckState {
    return {
        columns: []
    };
}

describe('deck/deck-store', () => {
    describe('resolveSubscriptionChannelId', () => {
        it('prefers channelId and falls back to id cleanly', () => {
            expect(resolveSubscriptionChannelId(SAMPLE_CHANNELS[0])).toBe('UC_ALPHA');
            expect(resolveSubscriptionChannelId(SAMPLE_CHANNELS[2])).toBe('/@gammalive');
        });
    });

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

    describe('column management (hasChannelColumn, addChannelColumn, removeChannelColumn, moveChannelColumn, shiftChannelColumn)', () => {
        it('adds unique columns immutably in insertion order and detects duplicates', () => {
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
            expect(hasChannelColumn(s2, '/@gammalive')).toBe(false);

            expect(s2.columns).toEqual([
                {
                    channelId: 'UC_ALPHA',
                    title: 'Alpha Tech',
                    handle: '@alphatech',
                    avatar: 'https://yt3.ggpht.com/alpha.jpg',
                    url: 'https://www.youtube.com/@alphatech'
                },
                {
                    channelId: 'UC_BETA',
                    title: 'Бета Медіа',
                    handle: '@beta_ua',
                    avatar: 'https://yt3.ggpht.com/beta.jpg',
                    url: 'https://www.youtube.com/@beta_ua'
                }
            ]);
        });

        it('removes columns immutably', () => {
            let state = createEmptyState();
            for (const ch of SAMPLE_CHANNELS) {
                state = addChannelColumn(state, ch);
            }

            expect(removeChannelColumn(state, 'UNKNOWN_ID')).toBe(state);
            expect(removeChannelColumn(state, '')).toBe(state);

            const afterRemove = removeChannelColumn(state, 'UC_ALPHA');
            expect(afterRemove.columns.map((c) => c.channelId)).toEqual([
                'UC_BETA',
                '/@gammalive'
            ]);
            expect(state.columns).toHaveLength(3);
        });

        it('moves columns forward and backward by channelId', () => {
            let state = createEmptyState();
            for (const ch of SAMPLE_CHANNELS) {
                state = addChannelColumn(state, ch);
            }

            const movedForward = moveChannelColumn(state, 'UC_ALPHA', '/@gammalive');
            expect(movedForward.columns.map((c) => c.channelId)).toEqual([
                'UC_BETA',
                '/@gammalive',
                'UC_ALPHA'
            ]);

            const movedBackward = moveChannelColumn(movedForward, 'UC_ALPHA', 'UC_BETA');
            expect(movedBackward.columns.map((c) => c.channelId)).toEqual([
                'UC_ALPHA',
                'UC_BETA',
                '/@gammalive'
            ]);

            expect(moveChannelColumn(state, 'UC_ALPHA', 'UC_ALPHA')).toBe(state);
            expect(moveChannelColumn(state, 'UC_ALPHA', 'NON_EXISTENT')).toBe(state);
        });

        it('shifts columns left and right by one step and ignores out-of-bounds shifts', () => {
            let state = createEmptyState();
            for (const ch of SAMPLE_CHANNELS) {
                state = addChannelColumn(state, ch);
            }

            expect(shiftChannelColumn(state, 'UC_ALPHA', -1)).toBe(state);
            expect(shiftChannelColumn(state, '/@gammalive', 1)).toBe(state);
            expect(shiftChannelColumn(state, 'UNKNOWN', 1)).toBe(state);
            expect(shiftChannelColumn(state, '   ', -1)).toBe(state);

            const shiftedRight = shiftChannelColumn(state, 'UC_ALPHA', 1);
            expect(shiftedRight.columns.map((c) => c.channelId)).toEqual([
                'UC_BETA',
                'UC_ALPHA',
                '/@gammalive'
            ]);

            const shiftedLeft = shiftChannelColumn(shiftedRight, '/@gammalive', -1);
            expect(shiftedLeft.columns.map((c) => c.channelId)).toEqual([
                'UC_BETA',
                '/@gammalive',
                'UC_ALPHA'
            ]);

            expect(state.columns.map((c) => c.channelId)).toEqual([
                'UC_ALPHA',
                'UC_BETA',
                '/@gammalive'
            ]);
        });
    });
});
