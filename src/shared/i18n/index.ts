import { en } from './en';
import { type PopupMessageKey, type PopupMessages, uk } from './uk';

export type { PopupMessageKey, PopupMessages };

export const LOCALES = Object.freeze({
    uk,
    en
});

export type SupportedLocale = keyof typeof LOCALES;

export const DEFAULT_LOCALE: SupportedLocale = 'uk';
export const FALLBACK_LOCALE: SupportedLocale = 'en';

export function isSupportedLocale(value: unknown): value is SupportedLocale {
    return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LOCALES, value);
}

export function isPopupMessageKey(key: string): key is PopupMessageKey {
    return Object.prototype.hasOwnProperty.call(uk, key);
}

export function resolveLocale(rawLang: unknown): SupportedLocale {
    if (typeof rawLang !== 'string') {
        return DEFAULT_LOCALE;
    }

    const trimmed = rawLang.trim().toLowerCase();
    if (!trimmed) {
        return DEFAULT_LOCALE;
    }

    const primary = trimmed.split(/[-_]/)[0];
    if (isSupportedLocale(primary)) {
        return primary;
    }

    return FALLBACK_LOCALE;
}

export function getPopupMessages(locale: SupportedLocale): PopupMessages {
    return LOCALES[locale];
}
