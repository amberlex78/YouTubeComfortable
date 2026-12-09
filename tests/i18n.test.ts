import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
    DEFAULT_LOCALE,
    FALLBACK_LOCALE,
    getPopupMessages,
    isPopupMessageKey,
    isSupportedLocale,
    LOCALES,
    resolveLocale
} from '../src/shared/i18n';
import { SETTING_KEYS } from '../src/shared/settings';

describe('popup i18n dictionaries and locale resolver', () => {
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

    it('validates supported locales and message keys safely', () => {
        expect(isSupportedLocale('uk')).toBe(true);
        expect(isSupportedLocale('en')).toBe(true);
        expect(isSupportedLocale('de')).toBe(false);
        expect(isSupportedLocale('__proto__')).toBe(false);
        expect(isSupportedLocale(null)).toBe(false);

        expect(isPopupMessageKey('tabFilters')).toBe(true);
        expect(isPopupMessageKey('hideShorts')).toBe(true);
        expect(isPopupMessageKey('unknownKey')).toBe(false);
        expect(isPopupMessageKey('__proto__')).toBe(false);
    });

    it('keeps all locale dictionaries aligned with non-empty translations for every setting and popup key', () => {
        const referenceKeys = Object.keys(LOCALES.uk).sort();

        for (const settingKey of SETTING_KEYS) {
            expect(referenceKeys).toContain(settingKey);
        }

        for (const [localeCode, messages] of Object.entries(LOCALES)) {
            expect(Object.keys(messages).sort(), `keys mismatch in ${localeCode}`).toEqual(
                referenceKeys
            );
            for (const [msgKey, value] of Object.entries(messages)) {
                expect(value.trim().length, `empty string for ${localeCode}.${msgKey}`).toBeGreaterThan(
                    0
                );
            }
        }

        expect(getPopupMessages('uk').tabFilters).toBe('Фільтри');
        expect(getPopupMessages('en').tabFilters).toBe('Filters');
    });

    it('matches every data-i18n and data-i18n-aria attribute in popup.html to a valid dictionary key', () => {
        const htmlPath = path.resolve(__dirname, '../src/popup/popup.html');
        const html = readFileSync(htmlPath, 'utf8');

        const attrMatches = [...html.matchAll(/data-i18n(?:-aria)?="([^"]+)"/g)];
        expect(attrMatches.length).toBeGreaterThan(0);

        for (const match of attrMatches) {
            const key = match[1];
            expect(isPopupMessageKey(key), `missing i18n key "${key}" in dictionaries`).toBe(true);
        }
    });
});
