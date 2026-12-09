import type { SupportedLocale } from './i18n';
import {
    extractStoredLocale,
    parseStoredDeckState,
    parseStoredLocale,
    parseStoredSettings,
    serializeDeckState,
    serializeSettings,
    STORAGE_KEYS
} from './storage-schema';
import type { DeckState, ExtensionSettings, SettingKey } from './types';

let settingsWriteChain: Promise<unknown> = Promise.resolve();

export async function loadSettings(): Promise<ExtensionSettings> {
    const result = await chrome.storage.local.get(STORAGE_KEYS.settings);
    return parseStoredSettings(result[STORAGE_KEYS.settings]);
}

export async function loadSettingsAndLocale(): Promise<{
    settings: ExtensionSettings;
    locale: SupportedLocale;
}> {
    const result = await chrome.storage.local.get(STORAGE_KEYS.settings);
    const rawEntry = result[STORAGE_KEYS.settings];
    return {
        settings: parseStoredSettings(rawEntry),
        locale: parseStoredLocale(rawEntry)
    };
}

export async function loadLocale(): Promise<SupportedLocale> {
    const result = await chrome.storage.local.get(STORAGE_KEYS.settings);
    return parseStoredLocale(result[STORAGE_KEYS.settings]);
}

export async function saveSettings(
    settings: ExtensionSettings,
    locale?: SupportedLocale
): Promise<void> {
    let resolvedLocale = locale;
    if (resolvedLocale === undefined) {
        const result = await chrome.storage.local.get(STORAGE_KEYS.settings);
        resolvedLocale = extractStoredLocale(result[STORAGE_KEYS.settings]);
    }
    await chrome.storage.local.set({
        [STORAGE_KEYS.settings]: serializeSettings(settings, resolvedLocale)
    });
}

export function updateSetting<K extends SettingKey>(
    key: K,
    value: ExtensionSettings[K]
): Promise<ExtensionSettings> {
    const nextOperation = settingsWriteChain
        .catch(() => undefined)
        .then(async () => {
            const result = await chrome.storage.local.get(STORAGE_KEYS.settings);
            const rawEntry = result[STORAGE_KEYS.settings];
            const current = parseStoredSettings(rawEntry);
            const locale = extractStoredLocale(rawEntry);
            const updated: ExtensionSettings = {
                ...current,
                [key]: value
            };
            await chrome.storage.local.set({
                [STORAGE_KEYS.settings]: serializeSettings(updated, locale)
            });
            return updated;
        });

    settingsWriteChain = nextOperation;
    return nextOperation;
}

export function updateLocale(locale: SupportedLocale): Promise<SupportedLocale> {
    const nextOperation = settingsWriteChain
        .catch(() => undefined)
        .then(async () => {
            const result = await chrome.storage.local.get(STORAGE_KEYS.settings);
            const rawEntry = result[STORAGE_KEYS.settings];
            if (extractStoredLocale(rawEntry) === locale) {
                return locale;
            }
            const currentSettings = parseStoredSettings(rawEntry);
            await chrome.storage.local.set({
                [STORAGE_KEYS.settings]: serializeSettings(currentSettings, locale)
            });
            return locale;
        });

    settingsWriteChain = nextOperation;
    return nextOperation;
}

export function subscribeSettings(
    onChange: (settings: ExtensionSettings) => void
): () => void {
    const listener = (
        changes: Record<string, chrome.storage.StorageChange>,
        areaName: string
    ): void => {
        if (areaName !== 'local' || !(STORAGE_KEYS.settings in changes)) {
            return;
        }
        onChange(parseStoredSettings(changes[STORAGE_KEYS.settings]?.newValue));
    };

    chrome.storage.onChanged.addListener(listener);
    return () => {
        chrome.storage.onChanged.removeListener(listener);
    };
}

export function subscribeLocale(
    onChange: (locale: SupportedLocale) => void
): () => void {
    const listener = (
        changes: Record<string, chrome.storage.StorageChange>,
        areaName: string
    ): void => {
        if (areaName !== 'local' || !(STORAGE_KEYS.settings in changes)) {
            return;
        }
        const change = changes[STORAGE_KEYS.settings];
        const prevLocale = parseStoredLocale(change?.oldValue);
        const nextLocale = parseStoredLocale(change?.newValue);
        if (prevLocale !== nextLocale) {
            onChange(nextLocale);
        }
    };

    chrome.storage.onChanged.addListener(listener);
    return () => {
        chrome.storage.onChanged.removeListener(listener);
    };
}

export async function loadDeckState(): Promise<DeckState> {
    const result = await chrome.storage.local.get(STORAGE_KEYS.deck);
    return parseStoredDeckState(result[STORAGE_KEYS.deck]);
}

export async function saveDeckState(state: DeckState): Promise<void> {
    await chrome.storage.local.set({
        [STORAGE_KEYS.deck]: serializeDeckState(state)
    });
}

export function subscribeDeckState(
    onChange: (state: DeckState) => void
): () => void {
    const listener = (
        changes: Record<string, chrome.storage.StorageChange>,
        areaName: string
    ): void => {
        if (areaName !== 'local' || !(STORAGE_KEYS.deck in changes)) {
            return;
        }
        onChange(parseStoredDeckState(changes[STORAGE_KEYS.deck]?.newValue));
    };

    chrome.storage.onChanged.addListener(listener);
    return () => {
        chrome.storage.onChanged.removeListener(listener);
    };
}
