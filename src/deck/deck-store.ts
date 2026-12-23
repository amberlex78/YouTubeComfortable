import {
    getGroupNameKey,
    isCanonicalChannelId,
    MAX_GROUP_NAME_LENGTH,
    normalizeGroupName
} from '../shared/storage-schema';
import type {
    ChannelGroupFilter,
    ChannelGroupNameError,
    ChannelMarkers,
    ChannelSortDirection,
    DeckChannelGroup,
    DeckColumnConfig,
    DeckState,
    SubscriptionChannel
} from '../shared/types';

export function resolveMarkedChannelIds(
    markers: ChannelMarkers,
    channels: readonly Pick<SubscriptionChannel, 'channelId' | 'handle'>[]
): ReadonlySet<string> {
    if (!markers.handles.size) return markers.channelIds;
    const ids = new Set(markers.channelIds);
    for (const { channelId, handle } of channels) {
        if (channelId && markers.handles.has(handle.toLowerCase())) ids.add(channelId);
    }
    return ids;
}

export function getGroupActivity(
    channelIds: readonly string[],
    updated: ReadonlySet<string>,
    live: ReadonlySet<string>
) {
    return {
        hasNewContent: channelIds.some((id) => updated.has(id)),
        isLive: channelIds.some((id) => live.has(id))
    };
}

export function resolveSubscriptionChannelId(
    channel: Pick<SubscriptionChannel, 'id' | 'channelId'>
): string {
    return (channel.channelId || channel.id).trim();
}

export function filterSubscriptionChannels(
    channels: readonly SubscriptionChannel[],
    query: string
): SubscriptionChannel[] {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) {
        return [...channels];
    }

    return channels.filter((ch) => {
        const titleMatch = (ch.title || '').toLowerCase().includes(normalizedQuery);
        const handleMatch = (ch.handle || '').toLowerCase().includes(normalizedQuery);
        return titleMatch || handleMatch;
    });
}

export function filterSubscriptionChannelsByTitle(
    channels: readonly SubscriptionChannel[],
    query: string
): SubscriptionChannel[] {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) {
        return [...channels];
    }

    return channels.filter((ch) => (ch.title || '').toLowerCase().includes(normalizedQuery));
}

export function toggleChannelSortDirection(direction: ChannelSortDirection): ChannelSortDirection {
    return direction === 'asc' ? 'desc' : 'asc';
}

const sortCollatorCache = new Map<string, Intl.Collator>();

function getSortCollator(locale?: string): Intl.Collator {
    const key = locale || '';
    let collator = sortCollatorCache.get(key);
    if (!collator) {
        collator = new Intl.Collator(locale || undefined, {
            usage: 'sort',
            sensitivity: 'base',
            numeric: true
        });
        sortCollatorCache.set(key, collator);
    }
    return collator;
}

export function sortSubscriptionChannels(
    channels: readonly SubscriptionChannel[],
    direction: ChannelSortDirection = 'asc',
    locale?: string
): SubscriptionChannel[] {
    const collator = getSortCollator(locale);
    const multiplier = direction === 'asc' ? 1 : -1;

    return [...channels].sort((a, b) => {
        const titleA = (a.title || '').trim();
        const titleB = (b.title || '').trim();
        const cmp = collator.compare(titleA, titleB);
        if (cmp !== 0) {
            return cmp * multiplier;
        }

        const idA = resolveSubscriptionChannelId(a);
        const idB = resolveSubscriptionChannelId(b);
        return idA.localeCompare(idB) * multiplier;
    });
}

function reorderColumnAt(
    columns: readonly DeckColumnConfig[],
    fromIndex: number,
    toIndex: number
): DeckColumnConfig[] {
    const nextColumns = [...columns];
    const [moved] = nextColumns.splice(fromIndex, 1);
    nextColumns.splice(toIndex, 0, moved);
    return nextColumns;
}

export function hasChannelColumn(state: DeckState, channelId: string): boolean {
    const cleanId = channelId.trim();
    if (!cleanId) {
        return false;
    }
    return state.columns.some((col) => col.channelId === cleanId);
}

export function addChannelColumn(
    state: DeckState,
    channel: SubscriptionChannel
): DeckState {
    const channelId = resolveSubscriptionChannelId(channel);
    if (!channelId || hasChannelColumn(state, channelId)) {
        return state;
    }

    const nextColumn: DeckColumnConfig = {
        channelId,
        title: channel.title,
        handle: channel.handle,
        avatar: channel.avatar,
        url: channel.url
    };

    return {
        ...state,
        columns: [...state.columns, nextColumn]
    };
}

export function removeChannelColumn(state: DeckState, channelId: string): DeckState {
    const cleanId = channelId.trim();
    if (!cleanId) {
        return state;
    }

    const remaining = state.columns.filter((col) => col.channelId !== cleanId);
    if (remaining.length === state.columns.length) {
        return state;
    }

    return {
        ...state,
        columns: remaining
    };
}

export function moveChannelColumn(
    state: DeckState,
    fromChannelId: string,
    toChannelId: string
): DeckState {
    const cleanFrom = fromChannelId.trim();
    const cleanTo = toChannelId.trim();
    if (!cleanFrom || !cleanTo || cleanFrom === cleanTo) {
        return state;
    }

    const fromIndex = state.columns.findIndex((col) => col.channelId === cleanFrom);
    const toIndex = state.columns.findIndex((col) => col.channelId === cleanTo);

    if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) {
        return state;
    }

    return {
        ...state,
        columns: reorderColumnAt(state.columns, fromIndex, toIndex)
    };
}

export function shiftChannelColumn(
    state: DeckState,
    channelId: string,
    direction: -1 | 1
): DeckState {
    const cleanId = channelId.trim();
    if (!cleanId) {
        return state;
    }

    const fromIndex = state.columns.findIndex((col) => col.channelId === cleanId);
    if (fromIndex === -1) {
        return state;
    }

    const toIndex = fromIndex + direction;
    if (toIndex < 0 || toIndex >= state.columns.length) {
        return state;
    }

    return {
        ...state,
        columns: reorderColumnAt(state.columns, fromIndex, toIndex)
    };
}

export function getCanonicalChannelId(channel: Pick<SubscriptionChannel, 'channelId'>): string {
    const id = channel.channelId.trim();
    return isCanonicalChannelId(id) ? id : '';
}

export function validateChannelGroupName(
    groups: readonly DeckChannelGroup[],
    rawName: string,
    editingGroupId?: string
): { ok: true; name: string } | { ok: false; reason: ChannelGroupNameError } {
    const name = normalizeGroupName(rawName);
    if (!name) return { ok: false, reason: 'empty' };
    if (name.length > MAX_GROUP_NAME_LENGTH) return { ok: false, reason: 'tooLong' };
    const key = getGroupNameKey(name);
    if (groups.some((group) => group.id !== editingGroupId && getGroupNameKey(group.name) === key)) {
        return { ok: false, reason: 'duplicate' };
    }
    return { ok: true, name };
}

export function createChannelGroup(state: DeckState, rawId: string, rawName: string): DeckState {
    const id = rawId.trim();
    const result = validateChannelGroupName(state.groups, rawName);
    if (!id || !result.ok || state.groups.some((group) => group.id === id)) return state;
    return { ...state, groups: [...state.groups, { id, name: result.name, channelIds: [] }] };
}

export function renameChannelGroup(state: DeckState, groupId: string, rawName: string): DeckState {
    const group = state.groups.find(({ id }) => id === groupId);
    const result = validateChannelGroupName(state.groups, rawName, groupId);
    if (!group || !result.ok || group.name === result.name) return state;
    return { ...state, groups: state.groups.map((item) => item === group ? { ...item, name: result.name } : item) };
}

export function deleteChannelGroup(state: DeckState, groupId: string): DeckState {
    const groups = state.groups.filter((group) => group.id !== groupId);
    return groups.length === state.groups.length ? state : { ...state, groups };
}

// Stored groups always have non-empty IDs.
export const UNGROUPED_SIDEBAR_ID = '';

export function getUngroupedSidebarGroup(
    state: DeckState, channels: readonly SubscriptionChannel[] | undefined, locale: string, name: string
): DeckChannelGroup | undefined {
    const channelIds = channels
        ? filterChannelsByGroup(channels, buildChannelGroupIndex(state.groups, locale), { kind: 'ungrouped' })
            .map(({ channelId }) => channelId)
        : [];
    if (channels && !channelIds.length) return undefined;
    return { id: UNGROUPED_SIDEBAR_ID, name, channelIds, sidebarExpanded: state.ungroupedExpanded };
}

export function setChannelGroupsSidebarExpanded(
    state: DeckState, groupIds: ReadonlySet<string>, expanded: boolean
): DeckState {
    let changed = false;
    const groups = state.groups.map((group) => {
        if (!groupIds.has(group.id) || Boolean(group.sidebarExpanded) === expanded) return group;
        changed = true;
        const updated = { ...group };
        if (expanded) updated.sidebarExpanded = true;
        else delete updated.sidebarExpanded;
        return updated;
    });
    if (groupIds.has(UNGROUPED_SIDEBAR_ID) && Boolean(state.ungroupedExpanded) !== expanded) {
        const next = { ...state, groups };
        if (expanded) next.ungroupedExpanded = true;
        else delete next.ungroupedExpanded;
        return next;
    }
    return changed ? { ...state, groups } : state;
}

export function setSidebarGroupCountsVisible(state: DeckState, visible: boolean): DeckState {
    const currentlyVisible = !state.hideSidebarGroupCounts;
    if (currentlyVisible === visible) return state;

    const next = { ...state };
    if (visible) delete next.hideSidebarGroupCounts;
    else next.hideSidebarGroupCounts = true;
    return next;
}

export function setSidebarGroupsUpdatesFirst(state: DeckState, enabled: boolean): DeckState {
    if (Boolean(state.sidebarGroupsUpdatesFirst) === enabled) return state;

    const next = { ...state };
    if (enabled) next.sidebarGroupsUpdatesFirst = true;
    else delete next.sidebarGroupsUpdatesFirst;
    return next;
}

export function setSidebarGroupsSortDescending(state: DeckState, enabled: boolean): DeckState {
    if (Boolean(state.sidebarGroupsSortDescending) === enabled) return state;

    const next = { ...state };
    if (enabled) next.sidebarGroupsSortDescending = true;
    else delete next.sidebarGroupsSortDescending;
    return next;
}

export function prioritizeSidebarGroupsWithUpdates<
    T extends { id: string; hasNewContent: boolean; isLive?: boolean }
>(groups: readonly T[]): T[] {
    const priority = (group: T): number => {
        if (group.id === UNGROUPED_SIDEBAR_ID) return 2;
        return group.isLive || group.hasNewContent ? 0 : 1;
    };
    return [...groups].sort((a, b) => priority(a) - priority(b));
}

export function prioritizeSidebarChannelsWithUpdates<
    T extends { hasNewContent: boolean; isLive: boolean }
>(channels: readonly T[]): T[] {
    const priority = (channel: T): number => {
        if (channel.isLive) return 0;
        return channel.hasNewContent ? 1 : 2;
    };
    return [...channels].sort((a, b) => priority(a) - priority(b));
}

export function setChannelGroupMembership(
    state: DeckState, groupId: string, rawId: string, member: boolean
): DeckState {
    const channelId = rawId.trim();
    const group = state.groups.find((item) => item.id === groupId);
    if (!isCanonicalChannelId(channelId) || !group || group.channelIds.includes(channelId) === member) {
        return state;
    }
    const channelIds = member
        ? [...group.channelIds, channelId]
        : group.channelIds.filter((id) => id !== channelId);
    return { ...state, groups: state.groups.map((item) => item === group ? { ...item, channelIds } : item) };
}

export function removeChannelFromGroups(state: DeckState, rawId: string): DeckState {
    const id = rawId.trim();
    let changed = false;
    const groups = state.groups.map((group) => {
        if (!group.channelIds.includes(id)) return group;
        changed = true;
        return { ...group, channelIds: group.channelIds.filter((channelId) => channelId !== id) };
    });
    return changed ? { ...state, groups } : state;
}

export function removeChannelFromDeck(state: DeckState, channelId: string): DeckState {
    return removeChannelFromGroups(removeChannelColumn(state, channelId), channelId);
}

export function filterChannelGroups(
    groups: readonly DeckChannelGroup[], query: string
): readonly DeckChannelGroup[] {
    const key = getGroupNameKey(query);
    return key ? groups.filter((group) => getGroupNameKey(group.name).includes(key)) : groups;
}

export function sortChannelGroups(
    groups: readonly DeckChannelGroup[], locale: string, direction: ChannelSortDirection = 'asc'
): DeckChannelGroup[] {
    const collator = getSortCollator(locale);
    const multiplier = direction === 'asc' ? 1 : -1;
    return [...groups].sort((a, b) =>
        (collator.compare(a.name, b.name) || a.id.localeCompare(b.id)) * multiplier
    );
}

export function buildChannelGroupIndex(
    groups: readonly DeckChannelGroup[], locale: string
): Map<string, DeckChannelGroup[]> {
    const index = new Map<string, DeckChannelGroup[]>();
    for (const group of sortChannelGroups(groups, locale)) {
        for (const id of group.channelIds) {
            const matches = index.get(id);
            if (matches) matches.push(group);
            else index.set(id, [group]);
        }
    }
    return index;
}

export function resolveChannelGroupFilter(
    filter: ChannelGroupFilter, groups: readonly DeckChannelGroup[]
): ChannelGroupFilter {
    return filter.kind === 'group' && !groups.some((group) => group.id === filter.groupId)
        ? { kind: 'all' } : filter;
}

export function filterChannelsByGroup(
    channels: readonly SubscriptionChannel[],
    index: ReadonlyMap<string, readonly DeckChannelGroup[]>,
    filter: ChannelGroupFilter
): readonly SubscriptionChannel[] {
    if (filter.kind === 'all') return channels;
    return channels.filter((channel) => {
        const groups = index.get(getCanonicalChannelId(channel)) ?? [];
        if (filter.kind === 'ungrouped') return groups.length === 0;
        if (filter.kind === 'grouped') return groups.length > 0;
        return groups.some((group) => group.id === filter.groupId);
    });
}

export function areChannelGroupsEqual(a: readonly DeckChannelGroup[], b: readonly DeckChannelGroup[]): boolean {
    return a === b || (a.length === b.length && a.every((group, i) => {
        const other = b[i];
        return group.id === other.id && group.name === other.name
            && group.channelIds.length === other.channelIds.length
            && group.channelIds.every((id, j) => id === other.channelIds[j]);
    }));
}
