import { POPUP_TABS } from '../src/popup/popup-config';
import { describe, expect, it } from 'vitest';
import {
    DEFAULT_LOCALE,
    FALLBACK_LOCALE,
    formatBackupFeedCount,
    formatBackupGroupCount,
    formatMessage,
    formatGroupChannelCount,
    getBackupMessages,
    getDeckMessages,
    getPopupMessages,
    isPopupMessageKey,
    isSupportedLocale,
    LOCALES,
    resolveLocale
} from '../src/shared/i18n';
import { SETTING_KEYS } from '../src/shared/settings';

function extractPlaceholders(template: string): string[] {
    return [...template.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort();
}

describe('i18n dictionaries (popup & deck) and locale resolver', () => {
    it('resolves Ukrainian and English language tags from YouTube html[lang]', () => {
        expect(resolveLocale('uk')).toBe('uk');
        expect(resolveLocale('uk-UA')).toBe('uk');
        expect(resolveLocale('  UK_ua ')).toBe('uk');

        expect(resolveLocale('en')).toBe('en');
        expect(resolveLocale('en-US')).toBe('en');
        expect(resolveLocale('en-GB')).toBe('en');
    });

    it('falls back to DEFAULT_LOCALE for empty/non-string input and FALLBACK_LOCALE for other languages', () => {
        expect(DEFAULT_LOCALE).toBe('uk');
        expect(FALLBACK_LOCALE).toBe('en');

        expect(resolveLocale('')).toBe('uk');
        expect(resolveLocale('   ')).toBe('uk');
        expect(resolveLocale(undefined)).toBe('uk');
        expect(resolveLocale(null)).toBe('uk');
        expect(resolveLocale(123)).toBe('uk');

        expect(resolveLocale('pl')).toBe('en');
        expect(resolveLocale('de-DE')).toBe('en');
        expect(resolveLocale('ja')).toBe('en');
    });

    it('validates supported locales and popup message keys safely', () => {
        expect(isSupportedLocale('uk')).toBe(true);
        expect(isSupportedLocale('en')).toBe(true);
        expect(isSupportedLocale('de')).toBe(false);
        expect(isSupportedLocale('__proto__')).toBe(false);
        expect(isSupportedLocale(null)).toBe(false);

        expect(isPopupMessageKey('tabSections')).toBe(true);
        expect(isPopupMessageKey('hideShorts')).toBe(true);
        expect(isPopupMessageKey('unknownKey')).toBe(false);
        expect(isPopupMessageKey('__proto__')).toBe(false);
    });

    it('formats message templates safely, including queries with special $ characters', () => {
        expect(formatMessage('{shown} of {total}', { shown: 5, total: '120+' })).toBe(
            '5 of 120+'
        );
        expect(formatMessage('No subscriptions found for “{query}”.', { query: '$& $1' })).toBe(
            'No subscriptions found for “$& $1”.'
        );
        expect(formatMessage('Keep {missing} intact', {})).toBe('Keep {missing} intact');
    });

    it('keeps popup, deck, and backup dictionaries aligned with non-empty strings and matching placeholders', () => {
        const refPopupKeys = Object.keys(LOCALES.uk.popup).sort();
        const refDeckKeys = Object.keys(LOCALES.uk.deck).sort();
        const refBackupKeys = Object.keys(LOCALES.uk.backup).sort();

        for (const settingKey of SETTING_KEYS) {
            expect(refPopupKeys).toContain(settingKey);
        }

        for (const [localeCode, bundle] of Object.entries(LOCALES)) {
            expect(Object.keys(bundle.popup).sort(), `popup keys mismatch in ${localeCode}`).toEqual(
                refPopupKeys
            );
            expect(Object.keys(bundle.deck).sort(), `deck keys mismatch in ${localeCode}`).toEqual(
                refDeckKeys
            );
            expect(Object.keys(bundle.backup).sort(), `backup keys mismatch in ${localeCode}`).toEqual(
                refBackupKeys
            );

            for (const [msgKey, value] of Object.entries(bundle.popup)) {
                expect(
                    value.trim().length,
                    `empty popup string for ${localeCode}.${msgKey}`
                ).toBeGreaterThan(0);
                expect(
                    extractPlaceholders(value),
                    `placeholder mismatch in ${localeCode}.popup.${msgKey}`
                ).toEqual(
                    extractPlaceholders(
                        LOCALES.uk.popup[msgKey as keyof typeof LOCALES.uk.popup]
                    )
                );
            }

            for (const [msgKey, value] of Object.entries(bundle.deck)) {
                expect(
                    value.trim().length,
                    `empty deck string for ${localeCode}.${msgKey}`
                ).toBeGreaterThan(0);
                expect(
                    extractPlaceholders(value),
                    `placeholder mismatch in ${localeCode}.deck.${msgKey}`
                ).toEqual(
                    extractPlaceholders(
                        LOCALES.uk.deck[msgKey as keyof typeof LOCALES.uk.deck]
                    )
                );
            }

            for (const [msgKey, value] of Object.entries(bundle.backup)) {
                expect(
                    value.trim().length,
                    `empty backup string for ${localeCode}.${msgKey}`
                ).toBeGreaterThan(0);
                expect(
                    extractPlaceholders(value),
                    `placeholder mismatch in ${localeCode}.backup.${msgKey}`
                ).toEqual(
                    extractPlaceholders(
                        LOCALES.uk.backup[msgKey as keyof typeof LOCALES.uk.backup]
                    )
                );
            }
        }

        expect(getPopupMessages('uk').tabSections).toBe('Розділи');
        expect(getPopupMessages('en').tabSections).toBe('Sections');
        expect(getDeckMessages('uk').navLabel).toBe('Відеодека');
        expect(getDeckMessages('en').navLabel).toBe('Video Deck');
        expect(getBackupMessages('uk').heading).toBe('Експорт та імпорт');
        expect(getBackupMessages('en').heading).toBe('Export & Import');
    });

    it('uses unique popup tabs and includes every setting once with valid translations', () => {
        expect(new Set(POPUP_TABS.map(({ id }) => id)).size).toBe(POPUP_TABS.length);

        const settings: string[] = [];
        for (const { title, groups } of POPUP_TABS) {
            expect(isPopupMessageKey(title)).toBe(true);
            for (const group of groups) {
                if ('caption' in group) expect(isPopupMessageKey(group.caption)).toBe(true);
                settings.push(...group.settings);
            }
        }
        expect(settings.sort()).toEqual([...SETTING_KEYS].sort());
        expect(POPUP_TABS[0].groups[0].settings.slice(1, 4))
            .toEqual(['hideSubscriptionFeed', 'hideNativeSubscriptions', 'hideSubscriptionGroups']);
        expect(POPUP_TABS.find(({ id }) => id === 'page')?.groups)
            .toEqual([
                {
                    caption: 'sectionHide',
                    settings: ['hidePageHeaderBanner', 'hideChannelFeaturedVideo', 'hideChannelMembers']
                },
                { settings: ['commentFontSize', 'sidebarWidth', 'columnMinWidth'] }
            ]);
    });
});

describe('group subscription counters', () => {
    it.each([
        [0, 'підписок'], [1, 'підписка'], [2, 'підписки'], [4, 'підписки'], [5, 'підписок'],
        [11, 'підписок'], [12, 'підписок'], [14, 'підписок'], [21, 'підписка'], [22, 'підписки'],
        [25, 'підписок'], [101, 'підписка'], [111, 'підписок']
    ])('formats %s subscriptions in Ukrainian', (count, word) => {
        expect(formatGroupChannelCount('uk', count)).toBe(`${count} ${word}`);
    });

    it.each([[0, 'subscriptions'], [1, 'subscription'], [2, 'subscriptions']])('formats %s subscriptions in English', (count, word) => {
        expect(formatGroupChannelCount('en', count)).toBe(`${count} ${word}`);
    });
});

describe('backup counters', () => {
    it.each([
        [0, 'стрічок', 'груп'],
        [1, 'стрічка', 'група'],
        [2, 'стрічки', 'групи'],
        [5, 'стрічок', 'груп'],
        [21, 'стрічка', 'група']
    ])('formats %s feeds and groups in Ukrainian', (count, feedWord, groupWord) => {
        expect(formatBackupFeedCount('uk', count)).toBe(`${count} ${feedWord}`);
        expect(formatBackupGroupCount('uk', count)).toBe(`${count} ${groupWord}`);
    });

    it.each([
        [0, 'feeds', 'groups'],
        [1, 'feed', 'group'],
        [2, 'feeds', 'groups']
    ])('formats %s feeds and groups in English', (count, feedWord, groupWord) => {
        expect(formatBackupFeedCount('en', count)).toBe(`${count} ${feedWord}`);
        expect(formatBackupGroupCount('en', count)).toBe(`${count} ${groupWord}`);
    });
});
