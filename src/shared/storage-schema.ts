import { DEFAULT_LOCALE, isSupportedLocale, type SupportedLocale } from './i18n';
import { DEFAULT_SETTINGS, resolveSettings } from './settings';
import type {
    DeckColumnConfig,
    DeckContentFilter,
    DeckState,
    ExtensionSettings
} from './types';

export const STORAGE_KEYS = Object.freeze({
    settings: 'ytc_settings',
    deck: 'ytc_deck'
});

export const CURRENT_SCHEMA_VERSION = 1;
export const MAX_WATCHED_VIDEO_IDS = 5000;

export interface PersistedSettingsV1 {
    version: typeof CURRENT_SCHEMA_VERSION;
    settings: ExtensionSettings;
    locale?: SupportedLocale;
}

export interface PersistedDeckStateV1 {
    version: typeof CURRENT_SCHEMA_VERSION;
    columns: DeckColumnConfig[];
    watchedVideoIds: string[];
}

export const DEFAULT_DECK_STATE: Readonly<DeckState> = Object.freeze({
    columns: [],
    watchedVideoIds: []
});

const VALID_CONTENT_FILTERS: ReadonlySet<DeckContentFilter> = new Set<DeckContentFilter>([
    'videos',
    'streams',
    'shorts'
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isDeckContentFilter(value: unknown): value is DeckContentFilter {
    return typeof value === 'string' && VALID_CONTENT_FILTERS.has(value as DeckContentFilter);
}

export function parseStoredSettings(rawEntry: unknown): ExtensionSettings {
    if (
        isPlainObject(rawEntry) &&
        rawEntry.version === CURRENT_SCHEMA_VERSION &&
        'settings' in rawEntry
    ) {
        return resolveSettings(rawEntry.settings);
    }
    return { ...DEFAULT_SETTINGS };
}

export function extractStoredLocale(rawEntry: unknown): SupportedLocale | undefined {
    if (
        isPlainObject(rawEntry) &&
        rawEntry.version === CURRENT_SCHEMA_VERSION &&
        isSupportedLocale(rawEntry.locale)
    ) {
        return rawEntry.locale;
    }
    return undefined;
}

export function parseStoredLocale(rawEntry: unknown): SupportedLocale {
    return extractStoredLocale(rawEntry) ?? DEFAULT_LOCALE;
}

export function serializeSettings(
    settings: ExtensionSettings,
    locale?: SupportedLocale
): PersistedSettingsV1 {
    const persisted: PersistedSettingsV1 = {
        version: CURRENT_SCHEMA_VERSION,
        settings: resolveSettings(settings)
    };
    if (isSupportedLocale(locale)) {
        persisted.locale = locale;
    }
    return persisted;
}

interface ParsedColumnCandidate {
    column: DeckColumnConfig;
    dedupeKey: string;
    rawOrder: number;
    initialIndex: number;
}

function parseColumnCandidate(
    rawColumn: unknown,
    initialIndex: number
): ParsedColumnCandidate | null {
    if (!isPlainObject(rawColumn)) {
        return null;
    }

    const rawChannelId = typeof rawColumn.channelId === 'string' ? rawColumn.channelId.trim() : '';
    const rawId = typeof rawColumn.id === 'string' ? rawColumn.id.trim() : '';

    if (!rawChannelId && !rawId) {
        return null;
    }

    const channelId = rawChannelId || rawId;
    const id = rawId || rawChannelId;
    const dedupeKey = channelId || id;

    const title = typeof rawColumn.title === 'string' ? rawColumn.title : '';
    const handle = typeof rawColumn.handle === 'string' ? rawColumn.handle : '';
    const avatar = typeof rawColumn.avatar === 'string' ? rawColumn.avatar : '';
    const url = typeof rawColumn.url === 'string' ? rawColumn.url : '';
    const rawOrder =
        typeof rawColumn.order === 'number' && Number.isFinite(rawColumn.order)
            ? rawColumn.order
            : Number.MAX_SAFE_INTEGER;

    const column: DeckColumnConfig = {
        id,
        channelId,
        title,
        handle,
        avatar,
        url,
        order: 0
    };

    if (typeof rawColumn.hideWatched === 'boolean') {
        column.hideWatched = rawColumn.hideWatched;
    }

    if (Array.isArray(rawColumn.enabledTypes)) {
        const uniqueFilters = new Set<DeckContentFilter>();
        for (const item of rawColumn.enabledTypes) {
            if (isDeckContentFilter(item)) {
                uniqueFilters.add(item);
            }
        }
        column.enabledTypes = Array.from(uniqueFilters);
    }

    return {
        column,
        dedupeKey,
        rawOrder,
        initialIndex
    };
}

function sanitizeColumns(rawColumns: unknown): DeckColumnConfig[] {
    if (!Array.isArray(rawColumns)) {
        return [];
    }

    const candidates: ParsedColumnCandidate[] = [];
    for (let i = 0; i < rawColumns.length; i++) {
        const parsed = parseColumnCandidate(rawColumns[i], i);
        if (parsed) {
            candidates.push(parsed);
        }
    }

    candidates.sort((a, b) => a.rawOrder - b.rawOrder || a.initialIndex - b.initialIndex);

    const seenKeys = new Set<string>();
    const normalized: DeckColumnConfig[] = [];

    for (const candidate of candidates) {
        if (seenKeys.has(candidate.dedupeKey)) {
            continue;
        }
        seenKeys.add(candidate.dedupeKey);
        normalized.push({
            ...candidate.column,
            order: normalized.length
        });
    }

    return normalized;
}

function sanitizeWatchedVideoIds(rawIds: unknown): string[] {
    if (!Array.isArray(rawIds)) {
        return [];
    }

    const unique = new Set<string>();
    for (const item of rawIds) {
        if (typeof item === 'string') {
            const trimmed = item.trim();
            if (trimmed.length > 0) {
                unique.add(trimmed);
            }
        }
    }

    const list = Array.from(unique);
    return list.length > MAX_WATCHED_VIDEO_IDS
        ? list.slice(-MAX_WATCHED_VIDEO_IDS)
        : list;
}

export function parseStoredDeckState(rawEntry: unknown): DeckState {
    if (!isPlainObject(rawEntry) || rawEntry.version !== CURRENT_SCHEMA_VERSION) {
        return {
            columns: [],
            watchedVideoIds: []
        };
    }

    return {
        columns: sanitizeColumns(rawEntry.columns),
        watchedVideoIds: sanitizeWatchedVideoIds(rawEntry.watchedVideoIds)
    };
}

export function serializeDeckState(state: DeckState): PersistedDeckStateV1 {
    const normalized = parseStoredDeckState({
        version: CURRENT_SCHEMA_VERSION,
        columns: state.columns,
        watchedVideoIds: state.watchedVideoIds
    });

    return {
        version: CURRENT_SCHEMA_VERSION,
        columns: normalized.columns,
        watchedVideoIds: normalized.watchedVideoIds
    };
}
