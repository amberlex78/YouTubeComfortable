import { DEFAULT_LOCALE } from './i18n';
import { DEFAULT_SETTINGS, isSettingKey } from './settings';
import {
    createEmptyDeckState,
    DECK_SCHEMA_VERSION,
    parseStoredDeckState,
    parseStoredSettingsState,
    serializeDeckState,
    serializeSettings,
    SETTINGS_SCHEMA_VERSION,
    type PersistedDeckStateV1,
    type PersistedSettingsV1
} from './storage-schema';
import type { DeckState, SettingsState } from './types';

export const BACKUP_APP_ID = 'youtube-comfortable';
export const BACKUP_FORMAT_VERSION = 1;
export const MAX_BACKUP_FILE_BYTES = 2 * 1024 * 1024;

export const BACKUP_SECTION_KEYS = Object.freeze(['settings', 'deck'] as const);
export type BackupSectionKey = (typeof BACKUP_SECTION_KEYS)[number];

const BACKUP_SECTION_SET: ReadonlySet<string> = new Set(BACKUP_SECTION_KEYS);
const KNOWN_SETTINGS_ENVELOPE_KEYS: ReadonlySet<string> = new Set(['version', 'locale', 'settings']);
const KNOWN_DECK_ENVELOPE_KEYS: ReadonlySet<string> = new Set([
    'version',
    'columns',
    'groups',
    'ungroupedExpanded',
    'hideSidebarGroupCounts',
    'sidebarGroupsUpdatesFirst',
    'sidebarGroupsSortDescending'
]);

export interface BackupData {
    settings?: PersistedSettingsV1;
    deck?: PersistedDeckStateV1;
}

export interface BackupBundle {
    app: typeof BACKUP_APP_ID;
    formatVersion: typeof BACKUP_FORMAT_VERSION;
    exportedAt: string;
    extensionVersion?: string;
    data: BackupData;
}

export type BackupWarning =
    | { code: 'unknownSection'; section: string }
    | { code: 'unknownField'; section: BackupSectionKey; field: string };

export type BackupErrorCode =
    | 'fileTooLarge'
    | 'invalidJson'
    | 'invalidFormat'
    | 'unsupportedFormatVersion'
    | 'noSupportedSections'
    | 'invalidSection'
    | 'unsupportedSectionVersion';

export interface BackupSummary {
    settingsIncluded: boolean;
    deckIncluded: boolean;
    columnCount: number;
    groupCount: number;
    exportedAt?: string;
    extensionVersion?: string;
}

export interface ParsedBackup {
    formatVersion: typeof BACKUP_FORMAT_VERSION;
    exportedAt?: string;
    extensionVersion?: string;
    settings?: SettingsState;
    deck?: DeckState;
    availableSections: BackupSectionKey[];
    summary: BackupSummary;
    warnings: BackupWarning[];
}

export type BackupParseResult =
    | {
          ok: true;
          backup: ParsedBackup;
      }
    | {
          ok: false;
          error: BackupErrorCode;
          details?: {
              section?: BackupSectionKey;
              version?: unknown;
          };
      };

export interface SerializeBackupInput {
    sections: readonly BackupSectionKey[];
    settingsState?: SettingsState;
    deckState?: DeckState;
    extensionVersion?: string;
    exportedAt?: string;
}

export interface SerializedBackup {
    bundle: BackupBundle;
    json: string;
    filename: string;
    summary: BackupSummary;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function normalizeSections(sections: readonly BackupSectionKey[]): BackupSectionKey[] {
    const selected = new Set(sections);
    return BACKUP_SECTION_KEYS.filter((key) => selected.has(key));
}

export function buildBackupFilename(exportedAt?: string): string {
    const dateMatch = typeof exportedAt === 'string' ? exportedAt.match(/^(\d{4}-\d{2}-\d{2})/) : null;
    const datePart = dateMatch ? dateMatch[1] : new Date().toISOString().slice(0, 10);
    return `${BACKUP_APP_ID}-backup-${datePart}.json`;
}

export function serializeBackup(input: SerializeBackupInput): SerializedBackup {
    const sections = normalizeSections(input.sections);
    const exportedAt = input.exportedAt?.trim() || new Date().toISOString();
    const extensionVersion = input.extensionVersion?.trim() || undefined;
    const data: BackupData = {};

    if (sections.includes('settings')) {
        data.settings = serializeSettings(
            input.settingsState?.settings ?? DEFAULT_SETTINGS,
            input.settingsState?.locale ?? DEFAULT_LOCALE
        );
    }

    if (sections.includes('deck')) {
        data.deck = serializeDeckState(input.deckState ?? createEmptyDeckState());
    }

    const bundle: BackupBundle = {
        app: BACKUP_APP_ID,
        formatVersion: BACKUP_FORMAT_VERSION,
        exportedAt,
        ...(extensionVersion ? { extensionVersion } : {}),
        data
    };

    const summary: BackupSummary = {
        settingsIncluded: data.settings !== undefined,
        deckIncluded: data.deck !== undefined,
        columnCount: data.deck?.columns.length ?? 0,
        groupCount: data.deck?.groups.length ?? 0,
        exportedAt,
        ...(extensionVersion ? { extensionVersion } : {})
    };

    return {
        bundle,
        json: JSON.stringify(bundle, null, 2),
        filename: buildBackupFilename(exportedAt),
        summary
    };
}

function getUtf8ByteLength(text: string): number {
    return new TextEncoder().encode(text).byteLength;
}

export function parseBackupJson(rawText: string): BackupParseResult {
    if (getUtf8ByteLength(rawText) > MAX_BACKUP_FILE_BYTES) {
        return { ok: false, error: 'fileTooLarge' };
    }

    let raw: unknown;
    try {
        raw = JSON.parse(rawText);
    } catch {
        return { ok: false, error: 'invalidJson' };
    }

    if (!isPlainObject(raw) || raw.app !== BACKUP_APP_ID) {
        return { ok: false, error: 'invalidFormat' };
    }

    if (!isPositiveInteger(raw.formatVersion)) {
        return { ok: false, error: 'invalidFormat' };
    }
    if (raw.formatVersion !== BACKUP_FORMAT_VERSION) {
        return {
            ok: false,
            error: 'unsupportedFormatVersion',
            details: { version: raw.formatVersion }
        };
    }

    if (!isPlainObject(raw.data)) {
        return { ok: false, error: 'invalidFormat' };
    }

    const data = raw.data;
    const warnings: BackupWarning[] = [];

    for (const key of Object.keys(data)) {
        if (!BACKUP_SECTION_SET.has(key)) {
            warnings.push({ code: 'unknownSection', section: key });
        }
    }

    const availableSections: BackupSectionKey[] = [];
    let parsedSettings: SettingsState | undefined;
    let parsedDeck: DeckState | undefined;

    if (Object.prototype.hasOwnProperty.call(data, 'settings') && data.settings !== undefined) {
        const entry = data.settings;
        if (!isPlainObject(entry) || !isPositiveInteger(entry.version)) {
            return { ok: false, error: 'invalidSection', details: { section: 'settings' } };
        }
        if (entry.version !== SETTINGS_SCHEMA_VERSION) {
            return {
                ok: false,
                error: 'unsupportedSectionVersion',
                details: { section: 'settings', version: entry.version }
            };
        }
        if (!isPlainObject(entry.settings)) {
            return { ok: false, error: 'invalidSection', details: { section: 'settings' } };
        }

        for (const key of Object.keys(entry)) {
            if (!KNOWN_SETTINGS_ENVELOPE_KEYS.has(key)) {
                warnings.push({ code: 'unknownField', section: 'settings', field: key });
            }
        }
        for (const key of Object.keys(entry.settings)) {
            if (!isSettingKey(key)) {
                warnings.push({ code: 'unknownField', section: 'settings', field: key });
            }
        }

        parsedSettings = parseStoredSettingsState(entry);
        availableSections.push('settings');
    }

    if (Object.prototype.hasOwnProperty.call(data, 'deck') && data.deck !== undefined) {
        const entry = data.deck;
        if (!isPlainObject(entry) || !isPositiveInteger(entry.version)) {
            return { ok: false, error: 'invalidSection', details: { section: 'deck' } };
        }
        if (entry.version !== DECK_SCHEMA_VERSION) {
            return {
                ok: false,
                error: 'unsupportedSectionVersion',
                details: { section: 'deck', version: entry.version }
            };
        }
        if (!Array.isArray(entry.columns) || !Array.isArray(entry.groups)) {
            return { ok: false, error: 'invalidSection', details: { section: 'deck' } };
        }

        for (const key of Object.keys(entry)) {
            if (!KNOWN_DECK_ENVELOPE_KEYS.has(key)) {
                warnings.push({ code: 'unknownField', section: 'deck', field: key });
            }
        }

        parsedDeck = parseStoredDeckState(entry);
        availableSections.push('deck');
    }

    if (availableSections.length === 0) {
        return { ok: false, error: 'noSupportedSections' };
    }

    const exportedAt =
        typeof raw.exportedAt === 'string' && raw.exportedAt.trim() ? raw.exportedAt.trim() : undefined;
    const extensionVersion =
        typeof raw.extensionVersion === 'string' && raw.extensionVersion.trim()
            ? raw.extensionVersion.trim()
            : undefined;

    const summary: BackupSummary = {
        settingsIncluded: parsedSettings !== undefined,
        deckIncluded: parsedDeck !== undefined,
        columnCount: parsedDeck?.columns.length ?? 0,
        groupCount: parsedDeck?.groups.length ?? 0,
        ...(exportedAt ? { exportedAt } : {}),
        ...(extensionVersion ? { extensionVersion } : {})
    };

    return {
        ok: true,
        backup: {
            formatVersion: BACKUP_FORMAT_VERSION,
            ...(exportedAt ? { exportedAt } : {}),
            ...(extensionVersion ? { extensionVersion } : {}),
            ...(parsedSettings ? { settings: parsedSettings } : {}),
            ...(parsedDeck ? { deck: parsedDeck } : {}),
            availableSections,
            summary,
            warnings
        }
    };
}
