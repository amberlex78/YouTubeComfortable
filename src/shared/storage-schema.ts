import { DEFAULT_LOCALE, isSupportedLocale } from './i18n';
import { DEFAULT_SETTINGS, resolveSettings } from './settings';
import type {
    DeckChannelGroup,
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

export const DECK_SCHEMA_VERSION = 1;

export const SETTINGS_SCHEMA_VERSION = 1;

export interface PersistedSettingsV1 {
    version: typeof SETTINGS_SCHEMA_VERSION;
    locale: SupportedLocale;
    settings: ExtensionSettings;
}

export interface PersistedDeckStateV1 extends DeckState {
    version: typeof DECK_SCHEMA_VERSION;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isCanonicalSettingsEnvelope(rawEntry: unknown): rawEntry is PersistedSettingsV1 {
    return (
        isPlainObject(rawEntry) &&
        rawEntry.version === SETTINGS_SCHEMA_VERSION &&
        isSupportedLocale(rawEntry.locale) &&
        isPlainObject(rawEntry.settings)
    );
}

export function isCanonicalDeckEnvelope(rawEntry: unknown): rawEntry is PersistedDeckStateV1 {
    return (
        isPlainObject(rawEntry) &&
        rawEntry.version === DECK_SCHEMA_VERSION &&
        Array.isArray(rawEntry.columns) &&
        Array.isArray(rawEntry.groups)
    );
}

export function parseStoredSettingsState(
    rawEntry: unknown,
    fallbackLocale: SupportedLocale = DEFAULT_LOCALE
): SettingsState {
    const defaultLocale = isSupportedLocale(fallbackLocale) ? fallbackLocale : DEFAULT_LOCALE;
    if (!isPlainObject(rawEntry) || rawEntry.version !== SETTINGS_SCHEMA_VERSION) {
        return {
            settings: { ...DEFAULT_SETTINGS },
            locale: defaultLocale
        };
    }

    return {
        settings: resolveSettings(rawEntry.settings),
        locale: isSupportedLocale(rawEntry.locale) ? rawEntry.locale : defaultLocale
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
        version: SETTINGS_SCHEMA_VERSION,
        locale: isSupportedLocale(locale) ? locale : DEFAULT_LOCALE,
        settings: resolveSettings(settings)
    };
}

function sanitizeHttpsUrl(raw: unknown): string {
    if (typeof raw !== 'string') {
        return '';
    }
    const trimmed = raw.trim();
    if (!trimmed || !URL.canParse(trimmed)) {
        return '';
    }
    try {
        return new URL(trimmed).protocol === 'https:' ? trimmed : '';
    } catch {
        return '';
    }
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
        avatar: sanitizeHttpsUrl(rawColumn.avatar),
        url: sanitizeHttpsUrl(rawColumn.url)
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

export const MAX_GROUP_NAME_LENGTH = 40;

export function normalizeGroupName(name: string): string {
    return name.trim().replace(/\s+/g, ' ');
}

export function getGroupNameKey(name: string): string {
    return normalizeGroupName(name).normalize('NFC').toLowerCase();
}

export function isCanonicalChannelId(id: string): boolean {
    return /^UC[\w-]+$/.test(id);
}

function sanitizeGroups(raw: unknown): DeckChannelGroup[] {
    if (!Array.isArray(raw)) {
        return [];
    }
    const groups: DeckChannelGroup[] = [];
    const ids = new Set<string>();
    const names = new Set<string>();
    for (const item of raw) {
        if (!isPlainObject(item)) continue;
        const id = typeof item.id === 'string' ? item.id.trim() : '';
        const name = typeof item.name === 'string'
            ? normalizeGroupName(item.name).slice(0, MAX_GROUP_NAME_LENGTH).trimEnd()
            : '';
        const key = getGroupNameKey(name);
        if (!id || !name || ids.has(id) || names.has(key)) continue;
        const channelIds = new Set<string>();
        if (Array.isArray(item.channelIds)) {
            for (const value of item.channelIds) {
                if (typeof value === 'string' && isCanonicalChannelId(value.trim())) {
                    channelIds.add(value.trim());
                }
            }
        }
        ids.add(id);
        names.add(key);
        const group: DeckChannelGroup = { id, name, channelIds: [...channelIds] };
        if (item.sidebarExpanded === true) group.sidebarExpanded = true;
        groups.push(group);
    }
    return groups;
}

export function createEmptyDeckState(): DeckState {
    return { columns: [], groups: [] };
}

export function parseStoredDeckState(rawEntry: unknown): DeckState {
    if (!isPlainObject(rawEntry) || rawEntry.version !== DECK_SCHEMA_VERSION) {
        return createEmptyDeckState();
    }

    return {
        columns: sanitizeColumns(rawEntry.columns),
        groups: sanitizeGroups(rawEntry.groups),
        ...(rawEntry.ungroupedExpanded === true ? { ungroupedExpanded: true as const } : {}),
        ...(rawEntry.hideSidebarGroupCounts === true ? { hideSidebarGroupCounts: true as const } : {}),
        ...(rawEntry.sidebarGroupsUpdatesFirst === true ? { sidebarGroupsUpdatesFirst: true as const } : {}),
        ...(rawEntry.sidebarGroupsSortDescending === true ? { sidebarGroupsSortDescending: true as const } : {})
    };
}

export function serializeDeckState(state: DeckState): PersistedDeckStateV1 {
    return {
        version: DECK_SCHEMA_VERSION,
        columns: sanitizeColumns(state.columns),
        groups: sanitizeGroups(state.groups),
        ...(state.ungroupedExpanded === true ? { ungroupedExpanded: true as const } : {}),
        ...(state.hideSidebarGroupCounts === true ? { hideSidebarGroupCounts: true as const } : {}),
        ...(state.sidebarGroupsUpdatesFirst === true ? { sidebarGroupsUpdatesFirst: true as const } : {}),
        ...(state.sidebarGroupsSortDescending === true ? { sidebarGroupsSortDescending: true as const } : {})
    };
}
