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

function enqueueSettingsMutation(
    mutator: (current: SettingsState) => SettingsState
): Promise<SettingsState> {
    const nextOperation = settingsWriteChain
        .catch(() => undefined)
        .then(async () => {
            const result = await chrome.storage.local.get(STORAGE_KEYS.settings);
            const rawEntry = result[STORAGE_KEYS.settings];
            const current = parseStoredSettingsState(rawEntry);
            const next = mutator(current);

            if (
                isCanonicalSettingsEnvelope(rawEntry) &&
                next.locale === current.locale &&
                areSettingsEqual(next.settings, current.settings)
            ) {
                return current;
            }

            await chrome.storage.local.set({
                [STORAGE_KEYS.settings]: serializeSettings(next.settings, next.locale)
            });
            return next;
        });

    settingsWriteChain = nextOperation;
    return nextOperation;
}

export async function loadSettingsState(): Promise<SettingsState> {
    const result = await chrome.storage.local.get(STORAGE_KEYS.settings);
    return parseStoredSettingsState(result[STORAGE_KEYS.settings]);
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

export function saveDeckState(state: DeckState): Promise<void> {
    const nextOperation = deckWriteChain
        .catch(() => undefined)
        .then(async () => {
            await chrome.storage.local.set({
                [STORAGE_KEYS.deck]: serializeDeckState(state)
            });
        });

    deckWriteChain = nextOperation;
    return nextOperation;
}

export function mutateDeckState(
    mutator: (current: DeckState) => DeckState
): Promise<DeckState> {
    const nextOperation = deckWriteChain
        .catch(() => undefined)
        .then(async () => {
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
            return {
                columns: serialized.columns
            };
        });

    deckWriteChain = nextOperation;
    return nextOperation;
}

export function subscribeDeckState(
    onChange: (state: DeckState) => void
): () => void {
    return subscribeLocalKey(STORAGE_KEYS.deck, (change) => {
        onChange(parseStoredDeckState(change.newValue));
    });
}
