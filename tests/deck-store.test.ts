import { describe, expect, it } from 'vitest';
import {
    addChannelColumn,
    areChannelGroupsEqual,
    buildChannelGroupIndex,
    createChannelGroup,
    deleteChannelGroup,
    filterChannelGroups,
    filterChannelsByGroup,
    getCanonicalChannelId,
    getGroupActivity,
    resolveMarkedChannelIds,
    filterSubscriptionChannels,
    filterSubscriptionChannelsByTitle,
    hasChannelColumn,
    moveChannelColumn,
    removeChannelColumn,
    removeChannelFromDeck,
    removeChannelFromGroups,
    renameChannelGroup,
    resolveChannelGroupFilter,
    resolveSubscriptionChannelId,
    setChannelGroupMembership,
    setChannelGroupsSidebarExpanded,
    setSidebarGroupCountsVisible,
    shiftChannelColumn,
    sortChannelGroups,
    sortSubscriptionChannels,
    toggleChannelSortDirection,
    validateChannelGroupName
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
        columns: [],
        groups: []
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

    describe('filterSubscriptionChannelsByTitle & sortSubscriptionChannels', () => {
        it('filters channels strictly by title without matching hidden @handle', () => {
            expect(filterSubscriptionChannelsByTitle(SAMPLE_CHANNELS, '   ')).toEqual(
                SAMPLE_CHANNELS
            );
            expect(
                filterSubscriptionChannelsByTitle(SAMPLE_CHANNELS, 'бета').map((ch) => ch.id)
            ).toEqual(['UC_BETA']);
            expect(
                filterSubscriptionChannelsByTitle(SAMPLE_CHANNELS, 'ALPHA').map((ch) => ch.id)
            ).toEqual(['UC_ALPHA']);
            expect(filterSubscriptionChannelsByTitle(SAMPLE_CHANNELS, '@beta_ua')).toEqual([]);
        });

        it('toggles sort direction between asc and desc', () => {
            expect(toggleChannelSortDirection('asc')).toBe('desc');
            expect(toggleChannelSortDirection('desc')).toBe('asc');
        });

        it('sorts channels immutably by title in asc/desc order with deterministic tie-breaking', () => {
            const unsorted: readonly SubscriptionChannel[] = [
                {
                    id: 'UC_Z',
                    channelId: 'UC_Z',
                    title: 'Явір Студія',
                    handle: '@yavir',
                    subscribers: '',
                    avatar: '',
                    url: ''
                },
                {
                    id: 'UC_DUP_2',
                    channelId: 'UC_DUP_2',
                    title: 'Абетка Коду',
                    handle: '@abetka2',
                    subscribers: '',
                    avatar: '',
                    url: ''
                },
                {
                    id: 'UC_M',
                    channelId: 'UC_M',
                    title: 'мова і технології',
                    handle: '@mova',
                    subscribers: '',
                    avatar: '',
                    url: ''
                },
                {
                    id: 'UC_DUP_1',
                    channelId: 'UC_DUP_1',
                    title: 'Абетка Коду',
                    handle: '@abetka1',
                    subscribers: '',
                    avatar: '',
                    url: ''
                }
            ];

            const snapshot = [...unsorted];
            const asc = sortSubscriptionChannels(unsorted, 'asc', 'uk');
            expect(unsorted).toEqual(snapshot);
            expect(asc.map((ch) => ch.id)).toEqual(['UC_DUP_1', 'UC_DUP_2', 'UC_M', 'UC_Z']);

            const desc = sortSubscriptionChannels(unsorted, 'desc', 'uk');
            expect(desc.map((ch) => ch.id)).toEqual(['UC_Z', 'UC_M', 'UC_DUP_2', 'UC_DUP_1']);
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

describe('channel groups', () => {
    it('normalizes names and rejects blanks, duplicates, and names longer than 40 characters', () => {
        const state = createChannelGroup(createEmptyState(), 'front', '  Фронт    енд  ');
        expect(state.groups).toEqual([{ id: 'front', name: 'Фронт енд', channelIds: [] }]);
        expect(validateChannelGroupName(state.groups, ' ФРОНТ енд ')).toEqual({ ok: false, reason: 'duplicate' });
        expect(validateChannelGroupName(state.groups, '   ')).toEqual({ ok: false, reason: 'empty' });
        expect(validateChannelGroupName(state.groups, 'ї'.repeat(40)).ok).toBe(true);
        expect(validateChannelGroupName(state.groups, 'ї'.repeat(41))).toEqual({ ok: false, reason: 'tooLong' });
        expect(createChannelGroup(state, 'other', 'Фронт енд')).toBe(state);
        expect(createChannelGroup(state, 'front', 'Different')).toBe(state);
    });

    it('renames a group in place and validates its name against other groups', () => {
        let state = createChannelGroup(addChannelColumn(createEmptyState(), SAMPLE_CHANNELS[0]), 'ai', 'AI');
        state = createChannelGroup(state, 'front', 'Frontend');
        state = setChannelGroupMembership(state, 'ai', 'UC_ALPHA', true);

        expect(renameChannelGroup(state, 'ai', ' AI ')).toBe(state);
        expect(renameChannelGroup(state, 'ai', ' FRONTEND ')).toBe(state);
        expect(renameChannelGroup(state, 'ai', ' ')).toBe(state);
        expect(renameChannelGroup(state, 'ai', 'ї'.repeat(41))).toBe(state);
        expect(renameChannelGroup(state, 'missing', 'New title')).toBe(state);

        const renamed = renameChannelGroup(state, 'ai', ' ai    tools ');
        expect(renamed.groups[0]).toEqual({ id: 'ai', name: 'ai tools', channelIds: ['UC_ALPHA'] });
        expect(renamed.groups[0].channelIds).toBe(state.groups[0].channelIds);
        expect(renamed.groups[1]).toBe(state.groups[1]);
        expect(renamed.columns).toBe(state.columns);
        expect(renameChannelGroup(state, 'ai', 'ai').groups[0].name).toBe('ai');
    });

    it('sets membership idempotently and deletes groups without touching columns', () => {
        const empty = createChannelGroup(addChannelColumn(createEmptyState(), SAMPLE_CHANNELS[0]), 'ai', 'AI');
        const state = setChannelGroupMembership(empty, 'ai', ' UC_ALPHA ', true);
        expect(empty.groups[0].channelIds).toEqual([]);
        expect(state.groups[0].channelIds).toEqual(['UC_ALPHA']);
        expect(setChannelGroupMembership(state, 'ai', 'UC_ALPHA', true)).toBe(state);
        expect(setChannelGroupMembership(state, 'missing', 'UC_ALPHA', true)).toBe(state);
        expect(setChannelGroupMembership(state, 'ai', '/@channel', true)).toBe(state);
        expect(setChannelGroupMembership(state, 'ai', '', true)).toBe(state);
        expect(setChannelGroupMembership(state, 'ai', 'UC_ALPHA', false)).toEqual(empty);
        expect(deleteChannelGroup(state, 'missing')).toBe(state);
        expect(deleteChannelGroup(state, 'ai')).toEqual({ columns: state.columns, groups: [] });
    });

    it('sets sidebar expansion per group and preserves it when the group changes', () => {
        let state = createChannelGroup(createEmptyState(), 'news', 'News');
        state = createChannelGroup(state, 'music', 'Music');
        const news = new Set(['news']);
        expect(setChannelGroupsSidebarExpanded(state, news, false)).toBe(state);
        expect(setChannelGroupsSidebarExpanded(state, new Set(['missing']), true)).toBe(state);

        const expanded = setChannelGroupsSidebarExpanded(state, news, true);
        expect(expanded.groups[0].sidebarExpanded).toBe(true);
        expect(expanded.groups[1]).toBe(state.groups[1]);
        expect(setChannelGroupsSidebarExpanded(expanded, news, true)).toBe(expanded);
        expect(setChannelGroupsSidebarExpanded(expanded, news, false)).toEqual(state);

        const renamed = renameChannelGroup(expanded, 'news', 'Daily news');
        const withMember = setChannelGroupMembership(renamed, 'news', 'UC_ALPHA', true);
        expect(withMember.groups[0]).toMatchObject({
            name: 'Daily news', channelIds: ['UC_ALPHA'], sidebarExpanded: true
        });
    });

    it('expands all selected groups from a mixed state and collapses them again', () => {
        const initial = createChannelGroup(createChannelGroup(createEmptyState(), 'news', 'News'), 'music', 'Music');
        const mixed = setChannelGroupsSidebarExpanded(initial, new Set(['news']), true);
        const ids = new Set(['news', 'music']);
        const expanded = setChannelGroupsSidebarExpanded(mixed, ids, true);
        expect(expanded.groups.every((group) => group.sidebarExpanded)).toBe(true);
        expect(expanded.groups[0]).toBe(mixed.groups[0]);
        expect(setChannelGroupsSidebarExpanded(expanded, ids, false)).toEqual(initial);
    });

    it('sets sidebar count visibility independently of sidebar expansion', () => {
        const state: DeckState = {
            columns: [],
            groups: [{ id: 'news', name: 'News', channelIds: ['UC_ALPHA'], sidebarExpanded: true }],
            ungroupedExpanded: true
        };
        expect(setSidebarGroupCountsVisible(state, true)).toBe(state);

        const hidden = setSidebarGroupCountsVisible(state, false);
        expect(hidden).toEqual({ ...state, hideSidebarGroupCounts: true });
        expect(hidden.groups).toBe(state.groups);
        expect(setSidebarGroupCountsVisible(hidden, false)).toBe(hidden);
        expect(setSidebarGroupCountsVisible(hidden, true)).toEqual(state);
    });

    it('cleans all memberships on unsubscribe even for channels without a feed', () => {
        let state = addChannelColumn(createEmptyState(), SAMPLE_CHANNELS[0]);
        for (const id of ['one', 'two']) {
            state = createChannelGroup(state, id, id);
            state = setChannelGroupMembership(state, id, 'UC_ALPHA', true);
            state = setChannelGroupMembership(state, id, 'UC_BETA', true);
        }
        expect(removeChannelFromGroups(state, 'missing')).toBe(state);
        const cleaned = removeChannelFromDeck(state, 'UC_BETA');
        expect(cleaned.columns).toBe(state.columns);
        expect(cleaned.groups.map((group) => group.channelIds)).toEqual([['UC_ALPHA'], ['UC_ALPHA']]);
        expect(removeChannelFromDeck(cleaned, 'UC_ALPHA')).toEqual({
            columns: [], groups: cleaned.groups.map((group) => ({ ...group, channelIds: [] }))
        });
    });

    it('searches group names case-insensitively with normalized whitespace', () => {
        const groups = [
            { id: 'ai', name: 'AI Tools', channelIds: [] },
            { id: 'frontend', name: 'Фронт енд', channelIds: [] }
        ];
        expect(filterChannelGroups(groups, '  фРОНТ   енд ')).toEqual([groups[1]]);
        expect(filterChannelGroups(groups, 'tools')).toEqual([groups[0]]);
        expect(filterChannelGroups(groups, 'Backend')).toEqual([]);
        expect(filterChannelGroups(groups, '  ')).toBe(groups);
    });

    it.each(['uk', 'en'])('sorts groups and filters channels using canonical ids (%s)', (locale) => {
        const groups = [
            { id: 'ten', name: 'AI 10', channelIds: ['UC_ALPHA'] },
            { id: 'two', name: 'AI 2', channelIds: ['UC_ALPHA', 'UC_BETA'] }
        ];
        expect(getCanonicalChannelId(SAMPLE_CHANNELS[2])).toBe('');
        expect(getCanonicalChannelId({ channelId: ' UC_ALPHA ' })).toBe('UC_ALPHA');
        expect(sortChannelGroups(groups, locale).map(({ id }) => id)).toEqual(['two', 'ten']);
        expect(sortChannelGroups(groups, locale, 'desc').map(({ id }) => id)).toEqual(['ten', 'two']);
        expect(sortChannelGroups([groups[0], { ...groups[0], id: 'a' }], locale).map(({ id }) => id)).toEqual(['a', 'ten']);
        const index = buildChannelGroupIndex(groups, locale);
        expect(index.get('UC_ALPHA')?.map(({ id }) => id)).toEqual(['two', 'ten']);
        expect(filterChannelsByGroup(SAMPLE_CHANNELS, index, { kind: 'all' })).toBe(SAMPLE_CHANNELS);
        expect(filterChannelsByGroup(SAMPLE_CHANNELS, index, { kind: 'ungrouped' })).toEqual([SAMPLE_CHANNELS[2]]);
        const groupedFilter = { kind: 'grouped' } as const;
        expect(filterChannelsByGroup(SAMPLE_CHANNELS, index, groupedFilter)).toEqual(SAMPLE_CHANNELS.slice(0, 2));
        expect(filterChannelsByGroup(SAMPLE_CHANNELS, buildChannelGroupIndex([], locale), groupedFilter)).toEqual([]);
        expect(resolveChannelGroupFilter(groupedFilter, [])).toBe(groupedFilter);
        const filter = { kind: 'group', groupId: 'ten' } as const;
        expect(filterChannelsByGroup(SAMPLE_CHANNELS, index, filter)).toEqual([SAMPLE_CHANNELS[0]]);
        expect(resolveChannelGroupFilter(filter, groups)).toBe(filter);
        expect(resolveChannelGroupFilter(filter, [])).toEqual({ kind: 'all' });
        expect(areChannelGroupsEqual(groups, groups.map((group) => ({ ...group, channelIds: [...group.channelIds] })))).toBe(true);
        expect(areChannelGroupsEqual(groups, [{ ...groups[0], channelIds: ['UC_BETA'] }, groups[1]])).toBe(false);
    });
});

describe('subscription group activity', () => {
    it('resolves handles case-insensitively without leaking matches between consumers', () => {
        const markers = { channelIds: new Set(['direct']), handles: new Set(['@music']) };
        const subscriptions = [{ channelId: 'music', handle: '@Music' }];
        const columns = [{ channelId: 'other', handle: '@Other' }];

        expect(resolveMarkedChannelIds(markers, subscriptions)).toEqual(new Set(['direct', 'music']));
        expect(resolveMarkedChannelIds(markers, columns)).toEqual(new Set(['direct']));
        expect(resolveMarkedChannelIds(markers, [])).toEqual(new Set(['direct']));
    });

    it('shows both indicators independently across groups sharing a live channel', () => {
        const updated = new Set(['news']);
        const live = new Set(['music']);
        expect(getGroupActivity(['news', 'music'], updated, live)).toEqual({ hasNewContent: true, isLive: true });
        expect(getGroupActivity(['music'], updated, live)).toEqual({ hasNewContent: false, isLive: true });
        expect(getGroupActivity([], updated, live)).toEqual({ hasNewContent: false, isLive: false });
    });

    it('clears a finished stream while keeping the new content marker', () => {
        const updated = new Set(['news']);
        const members = ['music', 'news'];
        expect(getGroupActivity(members, updated, new Set(['music'])).isLive).toBe(true);
        expect(getGroupActivity(members, updated, new Set())).toEqual({ hasNewContent: true, isLive: false });
    });
});
