import { MAX_WATCHED_VIDEO_IDS } from '../shared/storage-schema';
import type {
    DeckColumnConfig,
    DeckState,
    SubscriptionChannel
} from '../shared/types';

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

function matchesColumnKey(column: DeckColumnConfig, targetId: string): boolean {
    return column.channelId === targetId || column.id === targetId;
}

function reindexColumns(columns: readonly DeckColumnConfig[]): DeckColumnConfig[] {
    return columns.map((col, index) => ({
        ...col,
        order: index
    }));
}

export function hasChannelColumn(state: DeckState, channelId: string): boolean {
    const cleanId = channelId.trim();
    if (!cleanId) {
        return false;
    }
    return state.columns.some((col) => matchesColumnKey(col, cleanId));
}

export function addChannelColumn(
    state: DeckState,
    channel: SubscriptionChannel
): DeckState {
    const effectiveId = (channel.channelId || channel.id).trim();
    if (!effectiveId || hasChannelColumn(state, effectiveId)) {
        return state;
    }

    const nextColumn: DeckColumnConfig = {
        id: effectiveId,
        channelId: effectiveId,
        title: channel.title,
        handle: channel.handle,
        avatar: channel.avatar,
        url: channel.url,
        order: state.columns.length
    };

    return {
        ...state,
        columns: reindexColumns([...state.columns, nextColumn])
    };
}

export function removeChannelColumn(state: DeckState, columnId: string): DeckState {
    const cleanId = columnId.trim();
    if (!cleanId) {
        return state;
    }

    const remaining = state.columns.filter((col) => !matchesColumnKey(col, cleanId));
    if (remaining.length === state.columns.length) {
        return state;
    }

    return {
        ...state,
        columns: reindexColumns(remaining)
    };
}

export function moveChannelColumn(
    state: DeckState,
    fromColumnId: string,
    toColumnId: string
): DeckState {
    const cleanFrom = fromColumnId.trim();
    const cleanTo = toColumnId.trim();
    if (!cleanFrom || !cleanTo || cleanFrom === cleanTo) {
        return state;
    }

    const fromIndex = state.columns.findIndex((col) => matchesColumnKey(col, cleanFrom));
    const toIndex = state.columns.findIndex((col) => matchesColumnKey(col, cleanTo));

    if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) {
        return state;
    }

    const nextColumns = [...state.columns];
    const [moved] = nextColumns.splice(fromIndex, 1);
    nextColumns.splice(toIndex, 0, moved);

    return {
        ...state,
        columns: reindexColumns(nextColumns)
    };
}

export function markVideoWatched(state: DeckState, videoId: string): DeckState {
    const cleanId = videoId.trim();
    if (!cleanId) {
        return state;
    }

    if (state.watchedVideoIds.includes(cleanId)) {
        if (state.watchedVideoIds.length <= MAX_WATCHED_VIDEO_IDS) {
            return state;
        }
        return {
            ...state,
            watchedVideoIds: state.watchedVideoIds.slice(-MAX_WATCHED_VIDEO_IDS)
        };
    }

    const nextIds = [...state.watchedVideoIds, cleanId];
    return {
        ...state,
        watchedVideoIds:
            nextIds.length > MAX_WATCHED_VIDEO_IDS
                ? nextIds.slice(-MAX_WATCHED_VIDEO_IDS)
                : nextIds
    };
}

export function unmarkVideoWatched(state: DeckState, videoId: string): DeckState {
    const cleanId = videoId.trim();
    if (!cleanId || !state.watchedVideoIds.includes(cleanId)) {
        return state;
    }

    return {
        ...state,
        watchedVideoIds: state.watchedVideoIds.filter((id) => id !== cleanId)
    };
}
