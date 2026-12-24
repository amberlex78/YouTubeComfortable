import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    BACKUP_APP_ID,
    BACKUP_FORMAT_VERSION,
    BACKUP_SECTION_KEYS,
    buildBackupFilename,
    MAX_BACKUP_FILE_BYTES,
    parseBackupJson,
    serializeBackup
} from '../src/shared/backup-schema';
import { DEFAULT_SETTINGS } from '../src/shared/settings';
import { exportStorageSnapshot, importStorageSnapshot } from '../src/shared/storage';
import {
    DECK_SCHEMA_VERSION,
    SETTINGS_SCHEMA_VERSION,
    STORAGE_KEYS
} from '../src/shared/storage-schema';
import type { DeckState, SettingsState } from '../src/shared/types';

const SAMPLE_SETTINGS_STATE: SettingsState = {
    locale: 'en',
    settings: {
        ...DEFAULT_SETTINGS,
        commentFontSize: '18px',
        sidebarWidth: '280px',
        hideShorts: false,
        hideChannelMembers: true
    }
};

const SAMPLE_DECK_STATE: DeckState = {
    columns: [
        {
            channelId: 'UC_ALPHA',
            title: 'Alpha Channel',
            handle: '@alpha',
            avatar: 'https://yt3.ggpht.com/alpha.jpg',
            url: 'https://www.youtube.com/@alpha'
        }
    ],
    groups: [
        {
            id: 'grp-1',
            name: 'Tech',
            channelIds: ['UC_ALPHA'],
            sidebarExpanded: true
        }
    ],
    hideSidebarGroupCounts: true,
    sidebarGroupsUpdatesFirst: true
};

describe('backup-schema', () => {
    it('exports expected constants and deterministic backup filenames', () => {
        expect(BACKUP_APP_ID).toBe('youtube-comfortable');
        expect(BACKUP_FORMAT_VERSION).toBe(1);
        expect(MAX_BACKUP_FILE_BYTES).toBe(2 * 1024 * 1024);
        expect(BACKUP_SECTION_KEYS).toEqual(['settings', 'deck']);
        expect(buildBackupFilename('2026-12-25T00:30:00.000Z')).toBe(
            'youtube-comfortable-backup-2026-12-25.json'
        );
    });

    it('serializes and roundtrips a full backup bundle with pretty-printed JSON', () => {
        const serialized = serializeBackup({
            sections: ['deck', 'settings', 'settings'],
            settingsState: SAMPLE_SETTINGS_STATE,
            deckState: SAMPLE_DECK_STATE,
            extensionVersion: '1.0.0',
            exportedAt: '2026-12-25T00:30:00.000Z'
        });

        expect(serialized.filename).toBe('youtube-comfortable-backup-2026-12-25.json');
        expect(serialized.json).toContain('\n  "app": "youtube-comfortable"');
        expect(serialized.summary).toEqual({
            settingsIncluded: true,
            deckIncluded: true,
            columnCount: 1,
            groupCount: 1,
            exportedAt: '2026-12-25T00:30:00.000Z',
            extensionVersion: '1.0.0'
        });

        const parsed = parseBackupJson(serialized.json);
        expect(parsed).toEqual({
            ok: true,
            backup: {
                formatVersion: BACKUP_FORMAT_VERSION,
                exportedAt: '2026-12-25T00:30:00.000Z',
                extensionVersion: '1.0.0',
                settings: SAMPLE_SETTINGS_STATE,
                deck: SAMPLE_DECK_STATE,
                availableSections: ['settings', 'deck'],
                summary: serialized.summary,
                warnings: []
            }
        });
    });

    it('supports selective single-section backups (settings-only and deck-only)', () => {
        const settingsOnly = serializeBackup({
            sections: ['settings'],
            settingsState: SAMPLE_SETTINGS_STATE,
            exportedAt: '2026-12-25T00:30:00.000Z'
        });
        expect(settingsOnly.bundle.data.deck).toBeUndefined();
        const parsedSettings = parseBackupJson(settingsOnly.json);
        expect(parsedSettings.ok).toBe(true);
        if (parsedSettings.ok) {
            expect(parsedSettings.backup.availableSections).toEqual(['settings']);
            expect(parsedSettings.backup.settings).toEqual(SAMPLE_SETTINGS_STATE);
            expect(parsedSettings.backup.deck).toBeUndefined();
            expect(parsedSettings.backup.summary.settingsIncluded).toBe(true);
            expect(parsedSettings.backup.summary.deckIncluded).toBe(false);
        }

        const deckOnly = serializeBackup({
            sections: ['deck'],
            deckState: SAMPLE_DECK_STATE,
            exportedAt: '2026-12-25T00:30:00.000Z'
        });
        expect(deckOnly.bundle.data.settings).toBeUndefined();
        const parsedDeck = parseBackupJson(deckOnly.json);
        expect(parsedDeck.ok).toBe(true);
        if (parsedDeck.ok) {
            expect(parsedDeck.backup.availableSections).toEqual(['deck']);
            expect(parsedDeck.backup.settings).toBeUndefined();
            expect(parsedDeck.backup.deck).toEqual(SAMPLE_DECK_STATE);
            expect(parsedDeck.backup.summary.columnCount).toBe(1);
            expect(parsedDeck.backup.summary.groupCount).toBe(1);
        }
    });

    it('rejects oversized, malformed, and unrecognized backup inputs', () => {
        const oversized = 'a'.repeat(MAX_BACKUP_FILE_BYTES + 1);
        expect(parseBackupJson(oversized)).toEqual({ ok: false, error: 'fileTooLarge' });

        expect(parseBackupJson('{not-json')).toEqual({ ok: false, error: 'invalidJson' });
        expect(parseBackupJson('[]')).toEqual({ ok: false, error: 'invalidFormat' });
        expect(
            parseBackupJson(JSON.stringify({ app: 'other-ext', formatVersion: 1, data: {} }))
        ).toEqual({ ok: false, error: 'invalidFormat' });
        expect(
            parseBackupJson(JSON.stringify({ app: BACKUP_APP_ID, formatVersion: '1', data: {} }))
        ).toEqual({ ok: false, error: 'invalidFormat' });
        expect(
            parseBackupJson(JSON.stringify({ app: BACKUP_APP_ID, formatVersion: 1, data: [] }))
        ).toEqual({ ok: false, error: 'invalidFormat' });
    });

    it('explicitly rejects newer/unsupported formatVersion and section schema versions', () => {
        expect(
            parseBackupJson(
                JSON.stringify({
                    app: BACKUP_APP_ID,
                    formatVersion: BACKUP_FORMAT_VERSION + 1,
                    data: {}
                })
            )
        ).toEqual({
            ok: false,
            error: 'unsupportedFormatVersion',
            details: { version: BACKUP_FORMAT_VERSION + 1 }
        });

        expect(
            parseBackupJson(
                JSON.stringify({
                    app: BACKUP_APP_ID,
                    formatVersion: BACKUP_FORMAT_VERSION,
                    data: {
                        settings: {
                            version: SETTINGS_SCHEMA_VERSION + 1,
                            locale: 'uk',
                            settings: {}
                        }
                    }
                })
            )
        ).toEqual({
            ok: false,
            error: 'unsupportedSectionVersion',
            details: { section: 'settings', version: SETTINGS_SCHEMA_VERSION + 1 }
        });

        expect(
            parseBackupJson(
                JSON.stringify({
                    app: BACKUP_APP_ID,
                    formatVersion: BACKUP_FORMAT_VERSION,
                    data: {
                        deck: {
                            version: DECK_SCHEMA_VERSION + 1,
                            columns: [],
                            groups: []
                        }
                    }
                })
            )
        ).toEqual({
            ok: false,
            error: 'unsupportedSectionVersion',
            details: { section: 'deck', version: DECK_SCHEMA_VERSION + 1 }
        });
    });

    it('rejects missing supported sections and structurally corrupted sections', () => {
        expect(
            parseBackupJson(
                JSON.stringify({
                    app: BACKUP_APP_ID,
                    formatVersion: BACKUP_FORMAT_VERSION,
                    data: { futureNamespace: { version: 1 } }
                })
            )
        ).toEqual({ ok: false, error: 'noSupportedSections' });

        expect(
            parseBackupJson(
                JSON.stringify({
                    app: BACKUP_APP_ID,
                    formatVersion: BACKUP_FORMAT_VERSION,
                    data: {
                        settings: { version: SETTINGS_SCHEMA_VERSION, locale: 'uk', settings: [] }
                    }
                })
            )
        ).toEqual({
            ok: false,
            error: 'invalidSection',
            details: { section: 'settings' }
        });

        expect(
            parseBackupJson(
                JSON.stringify({
                    app: BACKUP_APP_ID,
                    formatVersion: BACKUP_FORMAT_VERSION,
                    data: {
                        deck: { version: DECK_SCHEMA_VERSION, columns: [] }
                    }
                })
            )
        ).toEqual({
            ok: false,
            error: 'invalidSection',
            details: { section: 'deck' }
        });
    });

    it('tolerates unknown future sections/fields with warnings and sanitizes unsafe values', () => {
        const raw = JSON.stringify({
            app: BACKUP_APP_ID,
            formatVersion: BACKUP_FORMAT_VERSION,
            exportedAt: '2026-12-25T00:30:00.000Z',
            extensionVersion: '1.2.0',
            data: {
                futureFeature: { version: 1, enabled: true },
                settings: {
                    version: SETTINGS_SCHEMA_VERSION,
                    locale: 'en',
                    futureMeta: true,
                    settings: {
                        hideShorts: false,
                        commentFontSize: '999px',
                        futureToggle: true
                    }
                },
                deck: {
                    version: DECK_SCHEMA_VERSION,
                    futureFlag: true,
                    columns: [
                        {
                            channelId: ' UC_SAFE ',
                            title: 'Safe',
                            handle: '@safe',
                            avatar: 'javascript:alert(1)',
                            url: 'https://www.youtube.com/@safe'
                        },
                        {
                            channelId: 'UC_SAFE',
                            title: 'Duplicate',
                            handle: '@dup',
                            avatar: '',
                            url: ''
                        }
                    ],
                    groups: [
                        {
                            id: 'g1',
                            name: '  AI   News  ',
                            channelIds: ['UC_SAFE', 'invalid-id', 'UC_SAFE']
                        }
                    ]
                }
            }
        });

        const result = parseBackupJson(raw);
        expect(result.ok).toBe(true);
        if (!result.ok) {
            return;
        }

        expect(result.backup.warnings).toEqual([
            { code: 'unknownSection', section: 'futureFeature' },
            { code: 'unknownField', section: 'settings', field: 'futureMeta' },
            { code: 'unknownField', section: 'settings', field: 'futureToggle' },
            { code: 'unknownField', section: 'deck', field: 'futureFlag' }
        ]);
        expect(result.backup.settings).toEqual({
            locale: 'en',
            settings: {
                ...DEFAULT_SETTINGS,
                hideShorts: false
            }
        });
        expect(result.backup.deck).toEqual({
            columns: [
                {
                    channelId: 'UC_SAFE',
                    title: 'Safe',
                    handle: '@safe',
                    avatar: '',
                    url: 'https://www.youtube.com/@safe'
                }
            ],
            groups: [
                {
                    id: 'g1',
                    name: 'AI News',
                    channelIds: ['UC_SAFE']
                }
            ]
        });
    });
});

describe('storage snapshot export/import', () => {
    const originalChrome = (globalThis as { chrome?: unknown }).chrome;
    const originalNavigator = globalThis.navigator;

    afterEach(() => {
        if (originalChrome === undefined) {
            delete (globalThis as { chrome?: unknown }).chrome;
        } else {
            (globalThis as { chrome?: unknown }).chrome = originalChrome;
        }
        Object.defineProperty(globalThis, 'navigator', {
            value: originalNavigator,
            configurable: true
        });
    });

    function installStorageMock(initialStore: Record<string, unknown>) {
        const store: Record<string, unknown> = { ...initialStore };
        const getCalls: unknown[] = [];
        const setCalls: Record<string, unknown>[] = [];
        const lockOrder: string[] = [];

        const storageLocal = {
            get: vi.fn(async (keys: string | string[]) => {
                getCalls.push(keys);
                const list = Array.isArray(keys) ? keys : [keys];
                const out: Record<string, unknown> = {};
                for (const key of list) {
                    if (key in store) {
                        out[key] = store[key];
                    }
                }
                return out;
            }),
            set: vi.fn(async (items: Record<string, unknown>) => {
                setCalls.push(items);
                Object.assign(store, items);
            })
        };

        (globalThis as { chrome?: unknown }).chrome = {
            storage: {
                local: storageLocal,
                onChanged: {
                    addListener: vi.fn(),
                    removeListener: vi.fn()
                }
            }
        };

        Object.defineProperty(globalThis, 'navigator', {
            value: {
                locks: {
                    request: vi.fn(async (name: string, task: () => Promise<unknown>) => {
                        lockOrder.push(name);
                        return await task();
                    })
                }
            },
            configurable: true
        });

        return { store, getCalls, setCalls, lockOrder };
    }

    it('exports using explicit STORAGE_KEYS and imports atomically while preserving local locale', async () => {
        const { store, getCalls, setCalls, lockOrder } = installStorageMock({
            [STORAGE_KEYS.settings]: {
                version: SETTINGS_SCHEMA_VERSION,
                locale: 'uk',
                settings: { ...DEFAULT_SETTINGS, hideShorts: true }
            },
            [STORAGE_KEYS.deck]: {
                version: DECK_SCHEMA_VERSION,
                columns: [],
                groups: []
            }
        });

        const exported = await exportStorageSnapshot({
            sections: ['settings', 'deck'],
            extensionVersion: '1.0.0',
            exportedAt: '2026-12-25T00:30:00.000Z'
        });
        expect(getCalls[0]).toEqual([STORAGE_KEYS.settings, STORAGE_KEYS.deck]);
        expect(exported.summary.settingsIncluded).toBe(true);
        expect(exported.summary.deckIncluded).toBe(true);

        const incoming = serializeBackup({
            sections: ['settings', 'deck'],
            settingsState: SAMPLE_SETTINGS_STATE,
            deckState: SAMPLE_DECK_STATE,
            extensionVersion: '1.0.0',
            exportedAt: '2026-12-25T00:30:00.000Z'
        });
        const parsed = parseBackupJson(incoming.json);
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;

        const result = await importStorageSnapshot({
            parsed: parsed.backup,
            sections: ['settings', 'deck']
        });

        expect(lockOrder).toEqual(['ytc_settings_write', 'ytc_deck_write']);
        expect(setCalls).toHaveLength(1);
        expect(Object.keys(setCalls[0]).sort()).toEqual(
            [STORAGE_KEYS.deck, STORAGE_KEYS.settings].sort()
        );
        // Preserves existing target profile locale ('uk') instead of overwriting with backup's 'en'
        expect(result.importedSections).toEqual(['settings', 'deck']);
        expect(result.settings?.locale).toBe('uk');
        expect(result.settings?.settings).toEqual(SAMPLE_SETTINGS_STATE.settings);
        expect(result.deck).toEqual(SAMPLE_DECK_STATE);
        expect((store[STORAGE_KEYS.settings] as { locale: string }).locale).toBe('uk');
    });

    it('uses imported locale on a fresh profile and leaves unselected sections untouched', async () => {
        const { store, setCalls, lockOrder } = installStorageMock({
            [STORAGE_KEYS.deck]: {
                version: DECK_SCHEMA_VERSION,
                columns: SAMPLE_DECK_STATE.columns,
                groups: SAMPLE_DECK_STATE.groups
            }
        });

        const incoming = serializeBackup({
            sections: ['settings', 'deck'],
            settingsState: SAMPLE_SETTINGS_STATE,
            deckState: { columns: [], groups: [] },
            extensionVersion: '1.0.0'
        });
        const parsed = parseBackupJson(incoming.json);
        expect(parsed.ok).toBe(true);
        if (!parsed.ok) return;

        const result = await importStorageSnapshot({
            parsed: parsed.backup,
            sections: ['settings']
        });

        expect(lockOrder).toEqual(['ytc_settings_write']);
        expect(setCalls).toHaveLength(1);
        expect(Object.keys(setCalls[0])).toEqual([STORAGE_KEYS.settings]);
        expect(result.importedSections).toEqual(['settings']);
        expect(result.settings?.locale).toBe('en');
        // Unselected deck section remains untouched
        expect((store[STORAGE_KEYS.deck] as { columns: unknown[] }).columns).toHaveLength(1);
    });
});
