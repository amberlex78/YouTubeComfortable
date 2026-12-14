import { expect, it } from 'vitest';
import {
    getUngroupedSidebarGroup,
    prioritizeSidebarGroupsWithUpdates,
    setChannelGroupsSidebarExpanded,
    setSidebarGroupsSortDescending,
    setSidebarGroupsUpdatesFirst,
    sortChannelGroups,
    UNGROUPED_SIDEBAR_ID
} from '../src/deck/deck-store';
import { parseStoredDeckState, serializeDeckState } from '../src/shared/storage-schema';

const channelId = 'UC' + 'a'.repeat(22);
const channel = { channelId, id: channelId, title: 'A', handle: '', url: '', subscribers: '', avatar: '' };
const group = { id: 'g', name: 'G', channelIds: [channelId] };
const state = { columns: [], groups: [group] };

it('shows unassigned subscriptions after removing the last group and hides an empty list', () => {
    expect(getUngroupedSidebarGroup(state, [channel], 'uk', 'Без групи')).toBeUndefined();
    expect(getUngroupedSidebarGroup({ ...state, groups: [] }, [channel], 'uk', 'Без групи')?.channelIds)
        .toEqual([channelId]);
    expect(getUngroupedSidebarGroup(state, undefined, 'uk', 'Без групи')).toBeDefined();
});

it('persists expansion without storing a synthetic group', () => {
    const ids = new Set([group.id, UNGROUPED_SIDEBAR_ID]);
    const saved = parseStoredDeckState(serializeDeckState(setChannelGroupsSidebarExpanded(state, ids, true)));
    expect(saved.ungroupedExpanded).toBe(true);
    expect(saved.groups).toEqual([{ ...group, sidebarExpanded: true }]);
    expect(setChannelGroupsSidebarExpanded(saved, ids, false)).toEqual(state);
    expect(parseStoredDeckState({ version: 1, ungroupedExpanded: 'true' }).ungroupedExpanded).toBeUndefined();
});

it('prioritizes groups with new content while preserving their relative order and keeping Ungrouped last', () => {
    const rows = [
        { id: 'a', hasNewContent: false, isLive: true },
        { id: 'b', hasNewContent: true },
        { id: 'c', hasNewContent: true },
        { id: 'd', hasNewContent: false },
        { id: UNGROUPED_SIDEBAR_ID, hasNewContent: true }
    ];
    expect(prioritizeSidebarGroupsWithUpdates(rows).map(({ id }) => id))
        .toEqual(['b', 'c', 'a', 'd', UNGROUPED_SIDEBAR_ID]);
    expect(rows.map(({ id }) => id)).toEqual(['a', 'b', 'c', 'd', UNGROUPED_SIDEBAR_ID]);
});

it('preserves Z–A name order within each update tier and keeps Ungrouped last', () => {
    const groups = [
        { id: 'a', name: 'Alpha', hasNewContent: true },
        { id: 'b', name: 'Beta', hasNewContent: false },
        { id: 'g', name: 'Gamma', hasNewContent: false },
        { id: 'z', name: 'Zeta', hasNewContent: true }
    ];
    const sorted = sortChannelGroups(groups.map((row) => ({ ...row, channelIds: [] })), 'en', 'desc');
    const rows = sorted.map(({ id }) => ({ id, hasNewContent: groups.some((row) => row.id === id && row.hasNewContent) }));
    rows.push({ id: UNGROUPED_SIDEBAR_ID, hasNewContent: true });
    expect(rows.map(({ id }) => id)).toEqual(['z', 'g', 'b', 'a', UNGROUPED_SIDEBAR_ID]);
    expect(prioritizeSidebarGroupsWithUpdates(rows).map(({ id }) => id))
        .toEqual(['z', 'a', 'g', 'b', UNGROUPED_SIDEBAR_ID]);
});

it('persists updates-first sorting independently of other sidebar options', () => {
    const initial = { ...state, hideSidebarGroupCounts: true as const, ungroupedExpanded: true as const };
    expect(setSidebarGroupsUpdatesFirst(initial, false)).toBe(initial);
    const enabled = setSidebarGroupsUpdatesFirst(initial, true);
    const saved = parseStoredDeckState(serializeDeckState(enabled));
    expect(saved).toEqual({ ...initial, sidebarGroupsUpdatesFirst: true });
    expect(setSidebarGroupsUpdatesFirst(enabled, true)).toBe(enabled);
    expect(setSidebarGroupsUpdatesFirst(saved, false)).toEqual(initial);
    expect(parseStoredDeckState({ version: 1, sidebarGroupsUpdatesFirst: 'true' })
        .sidebarGroupsUpdatesFirst).toBeUndefined();
});

it('persists Z–A independently of the other sidebar options and defaults older data to A–Z', () => {
    const initial = { ...state, hideSidebarGroupCounts: true as const, sidebarGroupsUpdatesFirst: true as const };
    const stored = serializeDeckState(initial);
    expect(parseStoredDeckState(stored)).toEqual(initial);
    expect(parseStoredDeckState({ ...stored, sidebarGroupsSortDescending: 'true' })).toEqual(initial);
    expect(setSidebarGroupsSortDescending(initial, false)).toBe(initial);

    const enabled = setSidebarGroupsSortDescending(initial, true);
    const saved = parseStoredDeckState(serializeDeckState(enabled));
    expect(saved).toEqual({ ...initial, sidebarGroupsSortDescending: true });
    expect(setSidebarGroupsSortDescending(enabled, true)).toBe(enabled);
    expect(setSidebarGroupsSortDescending(saved, false)).toEqual(initial);
});
