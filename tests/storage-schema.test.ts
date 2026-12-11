import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/shared/settings';
import {
    CURRENT_SCHEMA_VERSION,
    isCanonicalDeckEnvelope,
    isCanonicalSettingsEnvelope,
    parseStoredDeckState,
    parseStoredSettings,
    parseStoredSettingsState,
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
                    extraUnknownField: true
                }
            });

            expect(parsed).toEqual({
                ...DEFAULT_SETTINGS,
                hideShorts: false,
                hideFooterInfo: false
            });
            expect(parsed.showYouPodcasts).toBe(true);
        });

        it('serializes settings into canonical PersistedSettingsV1 envelope and roundtrips cleanly', () => {
            const custom = {
                ...DEFAULT_SETTINGS,
                hideExplore: false,
                showYouPlaylists: false,
                showYouPodcasts: false
            };

            const persistedDefault = serializeSettings(custom);
            expect(persistedDefault).toEqual({
                version: 1,
                locale: 'uk',
                settings: custom
            });
            expect(isCanonicalSettingsEnvelope(persistedDefault)).toBe(true);
            expect(parseStoredSettingsState(persistedDefault)).toEqual({
                settings: custom,
                locale: 'uk'
            });

            const persistedEn = serializeSettings(custom, 'en');
            expect(persistedEn).toEqual({
                version: 1,
                locale: 'en',
                settings: custom
            });
            expect(isCanonicalSettingsEnvelope(persistedEn)).toBe(true);
            expect(parseStoredSettingsState(persistedEn)).toEqual({
                settings: custom,
                locale: 'en'
            });
            expect(parseStoredSettings(persistedEn)).toEqual(custom);
        });

        it('normalizes missing or invalid locale in PersistedSettingsV1 to default uk', () => {
            expect(parseStoredSettingsState(undefined).locale).toBe('uk');
            expect(isCanonicalSettingsEnvelope(undefined)).toBe(false);
            expect(
                isCanonicalSettingsEnvelope({ version: 1, settings: DEFAULT_SETTINGS })
            ).toBe(false);
            expect(
                parseStoredSettingsState({
                    version: 1,
                    locale: 'unsupported',
                    settings: { hideShorts: false }
                })
            ).toEqual({
                locale: 'uk',
                settings: {
                    ...DEFAULT_SETTINGS,
                    hideShorts: false
                }
            });
        });
    });

    describe('parseStoredDeckState & serializeDeckState', () => {
        it('returns empty fresh DeckState for invalid or unversioned entries', () => {
            expect(parseStoredDeckState(undefined)).toEqual({ columns: [], groups: [] });
            expect(parseStoredDeckState(null)).toEqual({ columns: [], groups: [] });
            expect(parseStoredDeckState([])).toEqual({ columns: [], groups: [] });
            expect(
                parseStoredDeckState({
                    version: 99,
                    columns: [{ channelId: 'UC1' }]
                })
            ).toEqual({ columns: [], groups: [] });

            expect(isCanonicalDeckEnvelope(undefined)).toBe(false);
            expect(isCanonicalDeckEnvelope({ version: 1 })).toBe(false);
            expect(isCanonicalDeckEnvelope({ version: 1, columns: [] })).toBe(false);
            expect(isCanonicalDeckEnvelope({ version: 1, columns: [], groups: [] })).toBe(true);
            expect(parseStoredDeckState({ version: 1, columns: [], groups: {} }).groups).toEqual([]);
        });

        it('validates column fields, drops invalid/duplicate columns, and preserves array order', () => {
            const parsed = parseStoredDeckState({
                version: 1,
                columns: [
                    null,
                    'not-an-object',
                    { channelId: '   ' },
                    {
                        channelId: ' UC_FIRST ',
                        title: 'Перший канал',
                        handle: null,
                        avatar: 123,
                        url: undefined
                    },
                    {
                        channelId: 'UC_SECOND',
                        title: 'Другий канал',
                        handle: '@second',
                        avatar: 'https://yt3.ggpht.com/second.jpg',
                        url: 'https://www.youtube.com/@second'
                    },
                    {
                        channelId: 'UC_SECOND',
                        title: 'Дублікат другого каналу',
                        handle: '@dup',
                        avatar: '',
                        url: ''
                    },
                    {
                        channelId: 'UC_THIRD',
                        title: 'Третій канал',
                        handle: '@third',
                        avatar: '',
                        url: 'https://www.youtube.com/channel/UC_THIRD'
                    }
                ]
            });

            expect(parsed.columns).toEqual([
                {
                    channelId: 'UC_FIRST',
                    title: 'Перший канал',
                    handle: '',
                    avatar: '',
                    url: ''
                },
                {
                    channelId: 'UC_SECOND',
                    title: 'Другий канал',
                    handle: '@second',
                    avatar: 'https://yt3.ggpht.com/second.jpg',
                    url: 'https://www.youtube.com/@second'
                },
                {
                    channelId: 'UC_THIRD',
                    title: 'Третій канал',
                    handle: '@third',
                    avatar: '',
                    url: 'https://www.youtube.com/channel/UC_THIRD'
                }
            ]);
        });

        it('normalizes persisted groups and retains the first valid entry for each id and name', () => {
            const longName = 'я'.repeat(41);
            const parsed = parseStoredDeckState({
                version: 1,
                groups: [
                    null,
                    { id: ' ', name: 'Bad' },
                    { id: 'unnamed', name: ' ' },
                    { id: ' ai ', name: ' AI   Tools ', channelIds: [' UC_A ', null, '', '/@a', 'UC_A', 'UC_B'] },
                    { id: 'ai', name: 'Duplicate id' },
                    { id: 'duplicate', name: ' ai tools ' },
                    { id: 'uk', name: 'Фронт' },
                    { id: 'duplicate-uk', name: 'ФРОНТ' },
                    { id: 'long', name: longName }
                ]
            });
            expect(parsed.groups).toEqual([
                { id: 'ai', name: 'AI Tools', channelIds: ['UC_A', 'UC_B'] },
                { id: 'uk', name: 'Фронт', channelIds: [] },
                { id: 'long', name: longName.slice(0, 40), channelIds: [] }
            ]);
        });

        it('roundtrips expanded sidebar groups and treats missing or malformed values as collapsed', () => {
            const parsed = parseStoredDeckState({
                version: 1,
                groups: [
                    { id: 'a', name: 'News', sidebarExpanded: true },
                    { id: 'b', name: 'Music', sidebarExpanded: 'true' },
                    { id: 'c', name: 'Science' }
                ]
            });
            expect(parsed.groups).toEqual([
                { id: 'a', name: 'News', channelIds: [], sidebarExpanded: true },
                { id: 'b', name: 'Music', channelIds: [] },
                { id: 'c', name: 'Science', channelIds: [] }
            ]);
            expect(parseStoredDeckState(serializeDeckState(parsed))).toEqual(parsed);
        });

        it('serializes DeckState into PersistedDeckStateV1 and roundtrips cleanly', () => {
            const serialized = serializeDeckState({
                groups: [{ id: 'a', name: 'AI', channelIds: ['UC_A'] }],
                columns: [
                    {
                        channelId: 'UC_A',
                        title: 'Канал А',
                        handle: '@channel_a',
                        avatar: 'https://yt3.ggpht.com/a.jpg',
                        url: 'https://www.youtube.com/@channel_a'
                    }
                ]
            });

            expect(serialized).toEqual({
                version: 1,
                groups: [{ id: 'a', name: 'AI', channelIds: ['UC_A'] }],
                columns: [
                    {
                        channelId: 'UC_A',
                        title: 'Канал А',
                        handle: '@channel_a',
                        avatar: 'https://yt3.ggpht.com/a.jpg',
                        url: 'https://www.youtube.com/@channel_a'
                    }
                ]
            });

            expect(parseStoredDeckState(serialized)).toEqual({
                columns: serialized.columns,
                groups: serialized.groups
            });
        });
    });
});
