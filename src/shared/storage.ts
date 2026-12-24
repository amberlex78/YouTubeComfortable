import {
    serializeBackup,
    type BackupSectionKey,
    type ParsedBackup,
    type SerializedBackup
} from './backup-schema';
import { areSettingsEqual } from './settings';
import {
    isCanonicalDeckEnvelope,
    isCanonicalSettingsEnvelope,
    parseStoredDeckState,
    parseStoredSettings,
    parseStoredSettingsState,
    serializeDeckState,
    serializeSettings,
    STORAGE_KEYS
} from './storage-schema';
import type {
    DeckState,
    ExtensionSettings,
    SettingKey,
    SettingsState,
    SupportedLocale
} from './types';

let settingsWriteChain: Promise<unknown> = Promise.resolve();
let deckWriteChain: Promise<unknown> = Promise.resolve();

function subscribeLocalKey(
    key: string,
    onEntryChange: (change: chrome.storage.StorageChange) => void
): () => void {
    const listener = (
        changes: Record<string, chrome.storage.StorageChange>,
        areaName: string
    ): void => {
        if (areaName !== 'local' || !(key in changes)) {
            return;
        }
        const change = changes[key];
        if (change) {
            onEntryChange(change);
        }
    };

    chrome.storage.onChanged.addListener(listener);
    return () => {
        chrome.storage.onChanged.removeListener(listener);
    };
}

const SETTINGS_LOCK_NAME = 'ytc_settings_write';
const DECK_LOCK_NAME = 'ytc_deck_write';

async function withCrossTabLock<T>(lockName: string, task: () => Promise<T>): Promise<T> {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    if (locks && typeof locks.request === 'function') {
        return await locks.request(lockName, task);
    }
    return task();
}

function enqueueSettingsMutation(
    mutator: (current: SettingsState) => SettingsState
): Promise<SettingsState> {
    const nextOperation = settingsWriteChain
        .catch(() => undefined)
        .then(() => withCrossTabLock(SETTINGS_LOCK_NAME, async () => {
            const result = await chrome.storage.local.get(STORAGE_KEYS.settings);
            const rawEntry = result[STORAGE_KEYS.settings];
            const current = parseStoredSettingsState(rawEntry);
            const next = mutator(current);
            const serialized = serializeSettings(next.settings, next.locale);

            if (
                isCanonicalSettingsEnvelope(rawEntry) &&
                serialized.locale === current.locale &&
                areSettingsEqual(serialized.settings, current.settings)
            ) {
                return current;
            }

            await chrome.storage.local.set({
                [STORAGE_KEYS.settings]: serialized
            });
            return {
                settings: serialized.settings,
                locale: serialized.locale
            };
        }));

    settingsWriteChain = nextOperation;
    return nextOperation;
}

export async function loadSettingsState(
    fallbackLocale?: SupportedLocale
): Promise<SettingsState> {
    const result = await chrome.storage.local.get(STORAGE_KEYS.settings);
    return parseStoredSettingsState(result[STORAGE_KEYS.settings], fallbackLocale);
}

export async function loadSettings(): Promise<ExtensionSettings> {
    const result = await chrome.storage.local.get(STORAGE_KEYS.settings);
    return parseStoredSettings(result[STORAGE_KEYS.settings]);
}

export async function updateSetting<K extends SettingKey>(
    key: K,
    value: ExtensionSettings[K]
): Promise<ExtensionSettings> {
    const next = await enqueueSettingsMutation((current) => ({
        ...current,
        settings: {
            ...current.settings,
            [key]: value
        }
    }));
    return next.settings;
}

export async function updateLocale(locale: SupportedLocale): Promise<SupportedLocale> {
    const next = await enqueueSettingsMutation((current) => ({
        ...current,
        locale
    }));
    return next.locale;
}

export function subscribeSettings(
    onChange: (settings: ExtensionSettings) => void
): () => void {
    return subscribeLocalKey(STORAGE_KEYS.settings, (change) => {
        const nextSettings = parseStoredSettings(change.newValue);
        if (
            change.oldValue !== undefined &&
            areSettingsEqual(parseStoredSettings(change.oldValue), nextSettings)
        ) {
            return;
        }
        onChange(nextSettings);
    });
}

export async function loadDeckState(): Promise<DeckState> {
    const result = await chrome.storage.local.get(STORAGE_KEYS.deck);
    return parseStoredDeckState(result[STORAGE_KEYS.deck]);
}

export function mutateDeckState(
    mutator: (current: DeckState) => DeckState
): Promise<DeckState> {
    const nextOperation = deckWriteChain
        .catch(() => undefined)
        .then(() => withCrossTabLock(DECK_LOCK_NAME, async () => {
            const result = await chrome.storage.local.get(STORAGE_KEYS.deck);
            const rawEntry = result[STORAGE_KEYS.deck];
            const current = parseStoredDeckState(rawEntry);
            const next = mutator(current);

            if (isCanonicalDeckEnvelope(rawEntry) && next === current) {
                return current;
            }

            const serialized = serializeDeckState(next);
            await chrome.storage.local.set({
                [STORAGE_KEYS.deck]: serialized
            });
            const { version: _version, ...saved } = serialized;
            return saved;
        }));

    deckWriteChain = nextOperation;
    return nextOperation;
}

export function isContextInvalidatedError(err: unknown): boolean {
    if (!chrome?.runtime?.id) {
        return true;
    }
    return err instanceof Error && /Extension context invalidated/i.test(err.message);
}

export function subscribeDeckState(
    onChange: (state: DeckState) => void
): () => void {
    return subscribeLocalKey(STORAGE_KEYS.deck, (change) => {
        onChange(parseStoredDeckState(change.newValue));
    });
}

export interface ExportStorageSnapshotOptions {
    sections: readonly BackupSectionKey[];
    extensionVersion: string;
    exportedAt?: string;
}

export async function exportStorageSnapshot(
    options: ExportStorageSnapshotOptions
): Promise<SerializedBackup> {
    const includeSettings = options.sections.includes('settings');
    const includeDeck = options.sections.includes('deck');
    const keys: string[] = [];

    if (includeSettings) {
        keys.push(STORAGE_KEYS.settings);
    }
    if (includeDeck) {
        keys.push(STORAGE_KEYS.deck);
    }

    const result = keys.length > 0 ? await chrome.storage.local.get(keys) : {};

    return serializeBackup({
        sections: options.sections,
        ...(includeSettings ? { settingsState: parseStoredSettingsState(result[STORAGE_KEYS.settings]) } : {}),
        ...(includeDeck ? { deckState: parseStoredDeckState(result[STORAGE_KEYS.deck]) } : {}),
        extensionVersion: options.extensionVersion,
        exportedAt: options.exportedAt
    });
}

export interface ImportStorageSnapshotInput {
    parsed: ParsedBackup;
    sections: readonly BackupSectionKey[];
}

export interface ImportStorageSnapshotResult {
    importedSections: BackupSectionKey[];
    settings?: SettingsState;
    deck?: DeckState;
}

export function importStorageSnapshot(
    input: ImportStorageSnapshotInput
): Promise<ImportStorageSnapshotResult> {
    const wantSettings = input.sections.includes('settings') && input.parsed.settings !== undefined;
    const wantDeck = input.sections.includes('deck') && input.parsed.deck !== undefined;

    if (!wantSettings && !wantDeck) {
        return Promise.resolve({ importedSections: [] });
    }

    const execute = async (): Promise<ImportStorageSnapshotResult> => {
        const existing = wantSettings
            ? await chrome.storage.local.get(STORAGE_KEYS.settings)
            : {};

        const payload: Record<string, unknown> = {};
        const importedSections: BackupSectionKey[] = [];
        let savedSettings: SettingsState | undefined;
        let savedDeck: DeckState | undefined;

        if (wantSettings && input.parsed.settings) {
            const rawExisting = existing[STORAGE_KEYS.settings];
            const preservedLocale = isCanonicalSettingsEnvelope(rawExisting)
                ? rawExisting.locale
                : input.parsed.settings.locale;
            const serialized = serializeSettings(input.parsed.settings.settings, preservedLocale);
            payload[STORAGE_KEYS.settings] = serialized;
            importedSections.push('settings');
            savedSettings = {
                settings: serialized.settings,
                locale: serialized.locale
            };
        }

        if (wantDeck && input.parsed.deck) {
            const serialized = serializeDeckState(input.parsed.deck);
            payload[STORAGE_KEYS.deck] = serialized;
            importedSections.push('deck');
            const { version: _version, ...saved } = serialized;
            savedDeck = saved;
        }

        await chrome.storage.local.set(payload);

        return {
            importedSections,
            ...(savedSettings ? { settings: savedSettings } : {}),
            ...(savedDeck ? { deck: savedDeck } : {})
        };
    };

    const runWithLocks = (): Promise<ImportStorageSnapshotResult> => {
        if (wantSettings && wantDeck) {
            return withCrossTabLock(SETTINGS_LOCK_NAME, () =>
                withCrossTabLock(DECK_LOCK_NAME, execute)
            );
        }
        if (wantSettings) {
            return withCrossTabLock(SETTINGS_LOCK_NAME, execute);
        }
        return withCrossTabLock(DECK_LOCK_NAME, execute);
    };

    const prevChain =
        wantSettings && wantDeck
            ? Promise.all([
                  settingsWriteChain.catch(() => undefined),
                  deckWriteChain.catch(() => undefined)
              ])
            : wantSettings
              ? settingsWriteChain.catch(() => undefined)
              : deckWriteChain.catch(() => undefined);

    const nextOperation = prevChain.then(runWithLocks);
    if (wantSettings) {
        settingsWriteChain = nextOperation;
    }
    if (wantDeck) {
        deckWriteChain = nextOperation;
    }
    return nextOperation;
}
