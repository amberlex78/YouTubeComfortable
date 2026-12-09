import { DEFAULT_LOCALE, isSupportedLocale } from './i18n';
import { DEFAULT_SETTINGS, resolveSettings } from './settings';
import type {
    DeckColumnConfig,
    DeckState,
    ExtensionSettings,
    SettingsState,
    SupportedLocale
} from './types';

export const STORAGE_KEYS = Object.freeze({
    settings: 'ytc_settings',
    deck: 'ytc_deck'
});

export const CURRENT_SCHEMA_VERSION = 1;

export interface PersistedSettingsV1 {
    version: typeof CURRENT_SCHEMA_VERSION;
    locale: SupportedLocale;
    settings: ExtensionSettings;
}

export interface PersistedDeckStateV1 {
    version: typeof CURRENT_SCHEMA_VERSION;
    columns: DeckColumnConfig[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isCanonicalSettingsEnvelope(rawEntry: unknown): rawEntry is PersistedSettingsV1 {
    return (
        isPlainObject(rawEntry) &&
        rawEntry.version === CURRENT_SCHEMA_VERSION &&
        isSupportedLocale(rawEntry.locale) &&
        isPlainObject(rawEntry.settings)
    );
}

export function isCanonicalDeckEnvelope(rawEntry: unknown): rawEntry is PersistedDeckStateV1 {
    return (
        isPlainObject(rawEntry) &&
        rawEntry.version === CURRENT_SCHEMA_VERSION &&
        Array.isArray(rawEntry.columns)
    );
}

export function parseStoredSettingsState(rawEntry: unknown): SettingsState {
    if (!isPlainObject(rawEntry) || rawEntry.version !== CURRENT_SCHEMA_VERSION) {
        return {
            settings: { ...DEFAULT_SETTINGS },
            locale: DEFAULT_LOCALE
        };
    }

    return {
        settings: 'settings' in rawEntry ? resolveSettings(rawEntry.settings) : { ...DEFAULT_SETTINGS },
        locale: isSupportedLocale(rawEntry.locale) ? rawEntry.locale : DEFAULT_LOCALE
    };
}

export function parseStoredSettings(rawEntry: unknown): ExtensionSettings {
    return parseStoredSettingsState(rawEntry).settings;
}

export function serializeSettings(
    settings: ExtensionSettings,
    locale: SupportedLocale = DEFAULT_LOCALE
): PersistedSettingsV1 {
    return {
        version: CURRENT_SCHEMA_VERSION,
        locale: isSupportedLocale(locale) ? locale : DEFAULT_LOCALE,
        settings: resolveSettings(settings)
    };
}

function parseColumn(rawColumn: unknown): DeckColumnConfig | null {
    if (!isPlainObject(rawColumn)) {
        return null;
    }

    const channelId = typeof rawColumn.channelId === 'string' ? rawColumn.channelId.trim() : '';
    if (!channelId) {
        return null;
    }

    return {
        channelId,
        title: typeof rawColumn.title === 'string' ? rawColumn.title : '',
        handle: typeof rawColumn.handle === 'string' ? rawColumn.handle : '',
        avatar: typeof rawColumn.avatar === 'string' ? rawColumn.avatar : '',
        url: typeof rawColumn.url === 'string' ? rawColumn.url : ''
    };
}

function sanitizeColumns(rawColumns: unknown): DeckColumnConfig[] {
    if (!Array.isArray(rawColumns)) {
        return [];
    }

    const seenIds = new Set<string>();
    const normalized: DeckColumnConfig[] = [];

    for (const item of rawColumns) {
        const column = parseColumn(item);
        if (!column || seenIds.has(column.channelId)) {
            continue;
        }
        seenIds.add(column.channelId);
        normalized.push(column);
    }

    return normalized;
}

export function parseStoredDeckState(rawEntry: unknown): DeckState {
    if (!isPlainObject(rawEntry) || rawEntry.version !== CURRENT_SCHEMA_VERSION) {
        return {
            columns: []
        };
    }

    return {
        columns: sanitizeColumns(rawEntry.columns)
    };
}

export function serializeDeckState(state: DeckState): PersistedDeckStateV1 {
    return {
        version: CURRENT_SCHEMA_VERSION,
        columns: sanitizeColumns(state.columns)
    };
}
