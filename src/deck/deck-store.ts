import type {
    DeckColumnConfig,
    DeckState,
    SubscriptionChannel
} from '../shared/types';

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
