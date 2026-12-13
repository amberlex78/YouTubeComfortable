import { expect, it } from 'vitest';
import { getUngroupedSidebarGroup, setChannelGroupsSidebarExpanded, UNGROUPED_SIDEBAR_ID } from '../src/deck/deck-store';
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
