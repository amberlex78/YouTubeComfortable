import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/shared/settings';
import {
    CURRENT_SCHEMA_VERSION,
    DEFAULT_DECK_STATE,
    extractStoredLocale,
    MAX_WATCHED_VIDEO_IDS,
    parseStoredDeckState,
    parseStoredLocale,
    parseStoredSettings,
    serializeDeckState,
    serializeSettings,
    STORAGE_KEYS
} from '../src/shared/storage-schema';

describe('storage-schema (ytc_settings & ytc_deck v1)', () => {
    it('exposes atomic storage keys and schema constants', () => {
        expect(STORAGE_KEYS).toEqual({
            settings: 'ytc_settings',
            deck: 'ytc_deck'
        });
        expect(CURRENT_SCHEMA_VERSION).toBe(1);
        expect(MAX_WATCHED_VIDEO_IDS).toBe(5000);
        expect(DEFAULT_DECK_STATE).toEqual({
            columns: [],
            watchedVideoIds: []
        });
    });

    describe('parseStoredSettings & serializeSettings', () => {
        it('returns DEFAULT_SETTINGS when entry is missing, unversioned, or wrong version', () => {
            expect(parseStoredSettings(undefined)).toEqual(DEFAULT_SETTINGS);
            expect(parseStoredSettings(null)).toEqual(DEFAULT_SETTINGS);
            expect(parseStoredSettings('corrupted')).toEqual(DEFAULT_SETTINGS);
            expect(parseStoredSettings([])).toEqual(DEFAULT_SETTINGS);
            expect(parseStoredSettings({ hideShorts: false })).toEqual(DEFAULT_SETTINGS);
            expect(parseStoredSettings({ version: 2, settings: { hideShorts: false } })).toEqual(
                DEFAULT_SETTINGS
            );
            expect(parseStoredSettings({ version: 1 })).toEqual(DEFAULT_SETTINGS);
        });

        it('parses valid v1 settings and normalizes malformed fields', () => {
            const parsed = parseStoredSettings({
                version: 1,
                settings: {
                    hideShorts: false,
                    hideFooterInfo: false,
                    showYouDownloads: 'invalid',
                    extraLegacyField: true
                }
            });

            expect(parsed).toEqual({
                ...DEFAULT_SETTINGS,
                hideShorts: false,
                hideFooterInfo: false
            });
        });

        it('serializes settings into PersistedSettingsV1 envelope and roundtrips cleanly', () => {
            const custom = {
                ...DEFAULT_SETTINGS,
                hideExplore: false,
                showYouPlaylists: false
            };

            const persisted = serializeSettings(custom);
            expect(persisted).toEqual({
                version: 1,
                settings: custom
            });
            expect(parseStoredSettings(persisted)).toEqual(custom);
        });

        it('parses and serializes optional locale field inside ytc_settings v1', () => {
            expect(parseStoredLocale(undefined)).toBe('uk');
            expect(parseStoredLocale({ version: 1, settings: DEFAULT_SETTINGS })).toBe('uk');
            expect(
                parseStoredLocale({ version: 1, settings: DEFAULT_SETTINGS, locale: 'invalid' })
            ).toBe('uk');
            expect(extractStoredLocale({ version: 1, settings: DEFAULT_SETTINGS })).toBeUndefined();

            const persistedEn = serializeSettings(DEFAULT_SETTINGS, 'en');
            expect(persistedEn).toEqual({
                version: 1,
                settings: DEFAULT_SETTINGS,
                locale: 'en'
            });
            expect(parseStoredLocale(persistedEn)).toBe('en');
            expect(extractStoredLocale(persistedEn)).toBe('en');
        });
    });

    describe('parseStoredDeckState & serializeDeckState', () => {
        it('returns empty fresh DeckState for invalid or unversioned entries', () => {
            const fromUndefined = parseStoredDeckState(undefined);
            expect(fromUndefined).toEqual({ columns: [], watchedVideoIds: [] });
            expect(fromUndefined.columns).not.toBe(DEFAULT_DECK_STATE.columns);

            expect(parseStoredDeckState(null)).toEqual({ columns: [], watchedVideoIds: [] });
            expect(parseStoredDeckState([])).toEqual({ columns: [], watchedVideoIds: [] });
            expect(
                parseStoredDeckState({
                    version: 99,
                    columns: [{ id: 'UC1', channelId: 'UC1' }],
                    watchedVideoIds: ['vid1']
                })
            ).toEqual({ columns: [], watchedVideoIds: [] });
        });

        it('validates column fields, drops invalid/duplicate columns, and normalizes order (0..N-1)', () => {
            const parsed = parseStoredDeckState({
                version: 1,
                columns: [
                    null,
                    'not-an-object',
                    { id: '   ', channelId: '' }, // invalid: empty id and channelId
                    {
                        id: 'col-second',
                        channelId: 'UC_SECOND',
                        title: 'Другий канал',
                        handle: '@second',
                        avatar: 'https://yt3.ggpht.com/second.jpg',
                        url: 'https://www.youtube.com/@second',
                        order: 10,
                        hideWatched: true,
                        enabledTypes: ['videos', 'invalid-type', 'shorts', 'videos']
                    },
                    {
                        // Missing channelId -> falls back to id; lower order -> sorted first
                        id: 'UC_FIRST',
                        title: 'Перший канал',
                        handle: null,
                        avatar: 123,
                        url: undefined,
                        order: 2,
                        hideWatched: 'yes',
                        enabledTypes: 'not-an-array'
                    },
                    {
                        // Duplicate by channelId -> discarded
                        id: 'col-dup',
                        channelId: 'UC_SECOND',
                        title: 'Дублікат другого каналу',
                        handle: '@dup',
                        avatar: '',
                        url: '',
                        order: 99
                    },
                    {
                        // Missing id -> falls back to channelId; missing order -> placed at end
                        channelId: 'UC_THIRD',
                        title: 'Третій канал',
                        handle: '@third',
                        avatar: '',
                        url: 'https://www.youtube.com/channel/UC_THIRD'
                    }
                ],
                watchedVideoIds: ['  v1  ', 'v2', 'v1', '', '   ', 42, null, 'v3']
            });

            expect(parsed.columns).toEqual([
                {
                    id: 'UC_FIRST',
                    channelId: 'UC_FIRST',
                    title: 'Перший канал',
                    handle: '',
                    avatar: '',
                    url: '',
                    order: 0
                },
                {
                    id: 'col-second',
                    channelId: 'UC_SECOND',
                    title: 'Другий канал',
                    handle: '@second',
                    avatar: 'https://yt3.ggpht.com/second.jpg',
                    url: 'https://www.youtube.com/@second',
                    order: 1,
                    hideWatched: true,
                    enabledTypes: ['videos', 'shorts']
                },
                {
                    id: 'UC_THIRD',
                    channelId: 'UC_THIRD',
                    title: 'Третій канал',
                    handle: '@third',
                    avatar: '',
                    url: 'https://www.youtube.com/channel/UC_THIRD',
                    order: 2
                }
            ]);

            expect(parsed.watchedVideoIds).toEqual(['v1', 'v2', 'v3']);
        });

        it('caps watchedVideoIds to the most recent MAX_WATCHED_VIDEO_IDS entries', () => {
            const total = MAX_WATCHED_VIDEO_IDS + 25;
            const manyIds = Array.from({ length: total }, (_, idx) => `vid-${idx}`);

            const parsed = parseStoredDeckState({
                version: 1,
                columns: [],
                watchedVideoIds: manyIds
            });

            expect(parsed.watchedVideoIds).toHaveLength(MAX_WATCHED_VIDEO_IDS);
            expect(parsed.watchedVideoIds[0]).toBe('vid-25');
            expect(parsed.watchedVideoIds[MAX_WATCHED_VIDEO_IDS - 1]).toBe(`vid-${total - 1}`);
        });

        it('serializes DeckState into PersistedDeckStateV1 and roundtrips cleanly', () => {
            const serialized = serializeDeckState({
                columns: [
                    {
                        id: 'UC_A',
                        channelId: 'UC_A',
                        title: 'Канал А',
                        handle: '@channel_a',
                        avatar: 'https://yt3.ggpht.com/a.jpg',
                        url: 'https://www.youtube.com/@channel_a',
                        order: 5,
                        hideWatched: false,
                        enabledTypes: ['videos', 'streams']
                    }
                ],
                watchedVideoIds: ['abc', 'def', 'abc']
            });

            expect(serialized).toEqual({
                version: 1,
                columns: [
                    {
                        id: 'UC_A',
                        channelId: 'UC_A',
                        title: 'Канал А',
                        handle: '@channel_a',
                        avatar: 'https://yt3.ggpht.com/a.jpg',
                        url: 'https://www.youtube.com/@channel_a',
                        order: 0,
                        hideWatched: false,
                        enabledTypes: ['videos', 'streams']
                    }
                ],
                watchedVideoIds: ['abc', 'def']
            });

            expect(parseStoredDeckState(serialized)).toEqual({
                columns: serialized.columns,
                watchedVideoIds: serialized.watchedVideoIds
            });
        });
    });
});
